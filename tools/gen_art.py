"""Generates the gem art as SVG and rasterises it with rsvg-convert.
Each gem is a cut stone: an outline polygon, a smaller 'table' face in the middle and one facet per edge,
shaded by the angle of the facet to a light coming from the top left."""
import colorsys, math, os, subprocess

OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets', 'img')
os.makedirs(OUT, exist_ok=True)
LIGHT = (-0.55, -0.83)
SIZE = 128

def hsl(h, s, l):
    r, g, b = colorsys.hls_to_rgb(h / 360, max(0, min(1, l)), max(0, min(1, s)))
    return '#%02x%02x%02x' % (round(r * 255), round(g * 255), round(b * 255))

def poly(n, r, rot=0, cx=50, cy=52, sx=1.0, sy=1.0):
    return [(cx + math.cos(rot + i * 2 * math.pi / n) * r * sx, cy + math.sin(rot + i * 2 * math.pi / n) * r * sy) for i in range(n)]

def rounded_square(r, cut):
    # octagon with short diagonal edges = square with bevelled corners
    a, c = r, r * cut
    return [(50 - a + c, 52 - a), (50 + a - c, 52 - a), (50 + a, 52 - a + c), (50 + a, 52 + a - c),
            (50 + a - c, 52 + a), (50 - a + c, 52 + a), (50 - a, 52 + a - c), (50 - a, 52 - a + c)]

def pts(p): return ' '.join('%.2f,%.2f' % q for q in p)

def gem_svg(outline, hue, sat, lum, table_k=0.52, extra=''):
    cx = sum(p[0] for p in outline) / len(outline); cy = sum(p[1] for p in outline) / len(outline)
    table = [(cx + (x - cx) * table_k, cy - 2 + (y - cy) * table_k) for x, y in outline]
    facets = []
    n = len(outline)
    for i in range(n):
        a, b = outline[i], outline[(i + 1) % n]
        mx, my = (a[0] + b[0]) / 2 - cx, (a[1] + b[1]) / 2 - cy
        d = math.hypot(mx, my) or 1
        dot = (mx / d) * LIGHT[0] + (my / d) * LIGHT[1]          # +1 facing the light
        l = lum + dot * 0.17
        facets.append('<polygon points="%s" fill="%s"/>' % (pts([a, b, table[(i + 1) % n], table[i]]), hsl(hue, sat, l)))
        # thin bright edge on the lit facets
        if dot > 0.25:
            facets.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="1.6" stroke-linecap="round" opacity="%.2f"/>' % (pts([a, b]), '#ffffff', 0.25 + dot * 0.35))
    dark = hsl(hue, sat * 0.9, lum - 0.30)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 100 100">
<defs>
 <radialGradient id="tb" cx="38%" cy="32%" r="80%"><stop offset="0" stop-color="{hsl(hue, sat * 0.85, lum + 0.24)}"/><stop offset="0.55" stop-color="{hsl(hue, sat, lum + 0.05)}"/><stop offset="1" stop-color="{hsl(hue, sat, lum - 0.06)}"/></radialGradient>
 <filter id="sh" x="-20%" y="-20%" width="140%" height="150%"><feGaussianBlur stdDeviation="2.2"/></filter>
 <linearGradient id="gl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
</defs>
<polygon points="{pts([(x, y + 4.5) for x, y in outline])}" fill="#000" opacity="0.32" filter="url(#sh)"/>
<polygon points="{pts(outline)}" fill="{dark}" stroke="{dark}" stroke-width="3.2" stroke-linejoin="round"/>
{''.join(facets)}
<polygon points="{pts(table)}" fill="url(#tb)"/>
<polygon points="{pts(table)}" fill="none" stroke="#ffffff" stroke-opacity="0.35" stroke-width="1.1" stroke-linejoin="round"/>
<ellipse cx="{cx - 9}" cy="{cy - 13}" rx="{12}" ry="{6.5}" fill="url(#gl)" transform="rotate(-28 {cx - 9} {cy - 13})"/>
<path d="M{cx + 13},{cy - 18} l1.6,4.4 4.4,1.6 -4.4,1.6 -1.6,4.4 -1.6,-4.4 -4.4,-1.6 4.4,-1.6z" fill="#fff" opacity="0.9"/>
{extra}
</svg>'''

GEMS = {
    # name: (outline, hue, saturation, lightness)
    'ruby':     (rounded_square(36, 0.30), 352, 0.82, 0.50),
    'sapphire': (poly(16, 39, rot=math.pi / 16), 214, 0.86, 0.52),
    'emerald':  (poly(8, 40, rot=math.pi / 8, sy=1.0), 145, 0.70, 0.43),
    'topaz':    (poly(6, 41, rot=0, sy=0.98), 43, 0.95, 0.55),
    'amethyst': ([(50, 11), (88, 52), (50, 93), (12, 52)], 282, 0.62, 0.55),
}

def line_overlay(vertical):
    """Blast gem: a bright double arrow through the stone shows the direction it will clear."""
    arrow = 'M8,50 L24,36 L24,44 L76,44 L76,36 L92,50 L76,64 L76,56 L24,56 L24,64 Z'
    rot = ' transform="rotate(90 50 50)"' if vertical else ''
    return (f'<g{rot}><path d="{arrow}" fill="#000" opacity="0.35" transform="translate(0 2.5)"/>'
            f'<path d="{arrow}" fill="#fff6c9" stroke="#7a3d00" stroke-width="3.2" stroke-linejoin="round"/>'
            f'<path d="M26,46.5 L74,46.5" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.9"/></g>')

def glow_wrap(svg, color):
    """Adds a soft coloured halo behind a gem (used for the special gems)."""
    halo = (f'<defs><radialGradient id="halo"><stop offset="0.45" stop-color="{color}" stop-opacity="0.9"/>'
            f'<stop offset="1" stop-color="{color}" stop-opacity="0"/></radialGradient></defs>'
            f'<circle cx="50" cy="51" r="50" fill="url(#halo)"/>')
    k = svg.index('>') + 1
    return svg[:k] + halo + svg[k:]

def rainbow_svg():
    cols = ['#ff4d6d', '#ffb020', '#ffe14d', '#3ddc84', '#3d8bff', '#b45cff']
    sl = []
    for i, c in enumerate(cols):
        a0, a1 = i * 60 - 90, (i + 1) * 60 - 90
        x0, y0 = 50 + 40 * math.cos(math.radians(a0)), 52 + 40 * math.sin(math.radians(a0))
        x1, y1 = 50 + 40 * math.cos(math.radians(a1)), 52 + 40 * math.sin(math.radians(a1))
        sl.append(f'<path d="M50,52 L{x0:.2f},{y0:.2f} A40,40 0 0 1 {x1:.2f},{y1:.2f} Z" fill="{c}"/>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE}" height="{SIZE}" viewBox="0 0 100 100">
<defs><filter id="b" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="3"/></filter>
<radialGradient id="s" cx="40%" cy="35%" r="65%"><stop offset="0" stop-color="#fff" stop-opacity="0.95"/><stop offset="0.45" stop-color="#fff" stop-opacity="0.25"/><stop offset="1" stop-color="#2a0f4a" stop-opacity="0.45"/></radialGradient></defs>
<circle cx="50" cy="56" r="40" fill="#000" opacity="0.3" filter="url(#b)"/>
<g filter="url(#b)">{''.join(sl)}</g>
<circle cx="50" cy="52" r="38" fill="url(#s)"/>
<circle cx="50" cy="52" r="38.5" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="2.2"/>
<ellipse cx="38" cy="36" rx="13" ry="7" fill="#fff" opacity="0.8" transform="rotate(-30 38 36)"/>
</svg>'''

SPARK = '''<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<circle cx="32" cy="32" r="14" fill="url(#g)" opacity="0.9"/><path d="M32 2 L35 29 62 32 35 35 32 62 29 35 2 32 29 29Z" fill="#fff"/></svg>'''
DOT = '''<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><radialGradient id="g"><stop offset="0" stop-color="#fff"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.8"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="16" cy="16" r="16" fill="url(#g)"/></svg>'''
HAND_PATH = ('M62,32 C62,12 95,12 95,32 L95,92 C97,80 124,80 127,94 C131,84 155,86 155,102 C161,93 179,98 178,116 '
             'L176,142 C174,172 151,193 119,193 L101,193 C79,193 64,183 54,167 L25,124 C16,110 31,96 44,106 L62,124 Z')
HAND = ('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 200 200"><defs>'
        '<filter id="s" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>'
        '<linearGradient id="sk" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#f4f1fb"/><stop offset="1" stop-color="#d9d3ec"/></linearGradient></defs>'
        f'<path d="{HAND_PATH}" fill="#000" opacity="0.4" transform="translate(9 12)" filter="url(#s)"/>'
        f'<path d="{HAND_PATH}" fill="#20143c" stroke="#20143c" stroke-width="13" stroke-linejoin="round"/>'
        f'<path d="{HAND_PATH}" fill="url(#sk)"/>'
        '<path d="M127,94 C125,106 125,114 127,121 M155,102 C153,111 153,117 155,124" stroke="#c9c1de" stroke-width="4" fill="none" stroke-linecap="round"/>'
        '<path d="M66,60 C74,64 84,64 91,60" stroke="#ddd7ec" stroke-width="3.5" fill="none" stroke-linecap="round"/>'
        '<path d="M70,26 C74,20 82,20 86,24" stroke="#ffffff" stroke-width="4" fill="none" stroke-linecap="round" opacity="0.9"/>'
        '</svg>')

RING = '''<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 100 100"><defs><radialGradient id="r"><stop offset="0.62" stop-color="#fff" stop-opacity="0"/><stop offset="0.8" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs><circle cx="50" cy="50" r="50" fill="url(#r)"/></svg>'''

def rays_svg(n=16):
    p = []
    for i in range(n):
        a0, a1 = math.radians(i * 360 / n - 4.5), math.radians(i * 360 / n + 4.5)
        p.append(f'<path d="M100,100 L{100 + 100 * math.cos(a0):.1f},{100 + 100 * math.sin(a0):.1f} L{100 + 100 * math.cos(a1):.1f},{100 + 100 * math.sin(a1):.1f}Z"/>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 200 200"><defs>'
            '<radialGradient id="f"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>'
            '<mask id="m"><circle cx="100" cy="100" r="100" fill="url(#f)"/></mask></defs>'
            '<g fill="#fff" mask="url(#m)">' + ''.join(p) + '</g></svg>')

def star_svg(lit):
    pts_ = []
    for k in range(10):
        a = -math.pi / 2 + k * math.pi / 5; r = 46 if k % 2 == 0 else 21
        pts_.append((50 + math.cos(a) * r, 54 + math.sin(a) * r))
    inner = [(50 + (x - 50) * 0.72, 54 + (y - 54) * 0.72) for x, y in pts_]
    if lit:
        body = (f'<polygon points="{pts(pts_)}" fill="#b35a00" stroke="#7a3500" stroke-width="7" stroke-linejoin="round"/>'
                f'<polygon points="{pts(pts_)}" fill="url(#g)"/>'
                f'<polygon points="{pts(inner)}" fill="url(#g2)" opacity="0.95"/>'
                f'<polyline points="{pts([pts_[8], pts_[9], pts_[0]])}" fill="none" stroke="#fffbe0" stroke-width="2.2" stroke-linejoin="round" opacity="0.9"/>')
    else:
        body = (f'<polygon points="{pts(pts_)}" fill="#24124f" stroke="#160a33" stroke-width="7" stroke-linejoin="round"/>'
                f'<polygon points="{pts(inner)}" fill="#3a2278"/>')
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 100 100"><defs>'
            '<linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe46b"/><stop offset="1" stop-color="#ff9d00"/></linearGradient>'
            '<linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6b5"/><stop offset="1" stop-color="#ffc21f"/></linearGradient>'
            '<filter id="s"><feGaussianBlur stdDeviation="2"/></filter></defs>'
            f'<polygon points="{pts([(x, y + 4) for x, y in pts_])}" fill="#000" opacity="0.4" filter="url(#s)"/>' + body + '</svg>')

CONFETTI = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="24"><rect width="16" height="24" rx="3" fill="#fff"/></svg>'

def text_svg(w, h, lines, grad, stroke, sw):
    """Big outlined display text (rendered once, so the game does not need the font for it)."""
    t = []
    for (txt, y, size) in lines:
        t.append(f'<text x="{w / 2}" y="{y + 5}" text-anchor="middle" font-family="Nunito" font-weight="900" font-size="{size}" fill="#000" opacity="0.35" stroke="#000" stroke-width="{sw}" stroke-linejoin="round">{txt}</text>')
        t.append(f'<text x="{w / 2}" y="{y}" text-anchor="middle" font-family="Nunito" font-weight="900" font-size="{size}" fill="{stroke}" stroke="{stroke}" stroke-width="{sw}" stroke-linejoin="round">{txt}</text>')
        t.append(f'<text x="{w / 2}" y="{y}" text-anchor="middle" font-family="Nunito" font-weight="900" font-size="{size}" fill="url(#tg)">{txt}</text>')
        t.append(f'<text x="{w / 2}" y="{y}" text-anchor="middle" font-family="Nunito" font-weight="900" font-size="{size}" fill="url(#hl)">{txt}</text>')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}"><defs>'
            f'<linearGradient id="tg" x1="0" y1="0" x2="0" y2="1">' + ''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in grad) + '</linearGradient>'
            '<linearGradient id="hl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/></linearGradient>'
            '</defs>' + ''.join(t) + '</svg>')

def ribbon_svg():
    return ('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="170" viewBox="0 0 640 170"><defs>'
            '<linearGradient id="r" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff6aa2"/><stop offset="1" stop-color="#d81b60"/></linearGradient>'
            '<filter id="s"><feGaussianBlur stdDeviation="4"/></filter></defs>'
            '<path d="M40 70 L120 70 L120 150 L40 150 L70 110 Z" fill="#8e0d3e"/><path d="M600 70 L520 70 L520 150 L600 150 L570 110 Z" fill="#8e0d3e"/>'
            '<path d="M100 40 Q320 10 540 40 L540 130 Q320 100 100 130 Z" fill="#000" opacity="0.35" filter="url(#s)" transform="translate(0 8)"/>'
            '<path d="M100 40 Q320 10 540 40 L540 130 Q320 100 100 130 Z" fill="url(#r)" stroke="#7a0a33" stroke-width="6" stroke-linejoin="round"/>'
            '<path d="M112 52 Q320 24 528 52" stroke="#fff" stroke-opacity="0.45" stroke-width="5" fill="none" stroke-linecap="round"/>'
            '</svg>')

def render(svg, name, w=None):
    p = os.path.join(OUT, name + '.svg'); open(p, 'w').write(svg)
    cmd = ['rsvg-convert', '-f', 'png', '-o', os.path.join(OUT, name + '.png')] + (['-w', str(w)] if w else []) + [p]
    subprocess.run(cmd, check=True); os.remove(p)

import random
def crystal(x, base, w, h, hue, lean=0.0, glow=True):
    """A tall faceted crystal standing on `base` (y of its foot)."""
    top = (x + lean * h, base - h)
    l, r = (x - w / 2, base - h * 0.18), (x + w / 2, base - h * 0.18)
    sh = (x - w * 0.42, base), (x + w * 0.42, base)
    mid = (x + lean * h * 0.8 + w * 0.08, base - h * 0.2)
    out = ''
    if glow:
        out += f'<ellipse cx="{x}" cy="{base - h * 0.45}" rx="{w * 1.6}" ry="{h * 0.6}" fill="{hsl(hue, 0.9, 0.6)}" opacity="0.22" filter="url(#bl)"/>'
    out += f'<polygon points="{pts([top, l, sh[0], mid])}" fill="{hsl(hue, 0.75, 0.62)}"/>'
    out += f'<polygon points="{pts([top, mid, sh[1], r])}" fill="{hsl(hue, 0.8, 0.40)}"/>'
    out += f'<polygon points="{pts([mid, sh[0], sh[1]])}" fill="{hsl(hue, 0.8, 0.30)}"/>'
    out += f'<polyline points="{pts([l, top, r])}" fill="none" stroke="{hsl(hue, 1, 0.85)}" stroke-width="{max(2, w * 0.05):.1f}" stroke-linejoin="round" opacity="0.8"/>'
    return out

def cluster(cx, base, scale, hues, seed):
    rnd = random.Random(seed); out = ''
    items = []
    for k in range(7):
        items.append((cx + rnd.uniform(-1, 1) * 120 * scale, base + rnd.uniform(0, 20) * scale, rnd.uniform(40, 80) * scale,
                      rnd.uniform(160, 380) * scale, rnd.choice(hues), rnd.uniform(-0.35, 0.35)))
    for it in sorted(items, key=lambda t: -t[3]):
        out += crystal(*it)
    return out

def bg_svg(W, H, seed=3):
    rnd = random.Random(seed)
    stars = ''.join(f'<circle cx="{rnd.uniform(0, W):.0f}" cy="{rnd.uniform(0, H * 0.62):.0f}" r="{rnd.uniform(0.8, 3.2):.1f}" fill="#fff" opacity="{rnd.uniform(0.25, 0.95):.2f}"/>' for _ in range(170))
    def ridge(y, amp, step, color, op, s2):
        r2 = random.Random(s2); p = [(0, H)]; x = 0
        while x <= W + step:
            p.append((x, y - r2.uniform(0, amp))); x += step
            p.append((x - step / 2, y - r2.uniform(amp * 0.6, amp * 1.4)))
        p.append((W, H))
        return f'<polygon points="{pts(p)}" fill="{color}" opacity="{op}"/>'
    side = min(W, H)
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
<defs>
 <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#140733"/><stop offset="0.45" stop-color="#3b157c"/><stop offset="0.75" stop-color="#6a2a9e"/><stop offset="1" stop-color="#1c2f6e"/></linearGradient>
 <radialGradient id="moon" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff8e0"/><stop offset="0.25" stop-color="#ffe7a8" stop-opacity="0.9"/><stop offset="1" stop-color="#ff9ad5" stop-opacity="0"/></radialGradient>
 <linearGradient id="mist" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8fd8" stop-opacity="0"/><stop offset="0.5" stop-color="#c58cff" stop-opacity="0.35"/><stop offset="1" stop-color="#4a7bff" stop-opacity="0"/></linearGradient>
 <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1263"/><stop offset="1" stop-color="#0c0627"/></linearGradient>
 <filter id="bl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{side * 0.03:.0f}"/></filter>
 <filter id="bl2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="{side * 0.008:.0f}"/></filter>
</defs>
<rect width="{W}" height="{H}" fill="url(#sky)"/>
{stars}
<circle cx="{W * 0.78}" cy="{H * 0.13}" r="{side * 0.32}" fill="url(#moon)" opacity="0.55"/>
<circle cx="{W * 0.78}" cy="{H * 0.13}" r="{side * 0.07}" fill="#fff6dc"/>
{ridge(H * 0.62, H * 0.10, W * 0.09, '#4a1f8f', 0.85, 1)}
<rect x="0" y="{H * 0.5}" width="{W}" height="{H * 0.2}" fill="url(#mist)"/>
{ridge(H * 0.74, H * 0.08, W * 0.12, '#2e1468', 1, 2)}
<g filter="url(#bl2)" opacity="0.85">{cluster(W * 0.06, H * 0.80, side / 1080 * 1.1, [285, 300, 200], 4)}{cluster(W * 0.95, H * 0.78, side / 1080 * 1.2, [190, 280, 320], 5)}</g>
<rect x="0" y="{H * 0.82}" width="{W}" height="{H * 0.18}" fill="url(#ground)"/>
{cluster(W * 0.02, H * 1.0, side / 1080 * 1.5, [290, 320, 200, 45], 6)}
{cluster(W * 1.0, H * 1.0, side / 1080 * 1.6, [200, 280, 330], 7)}
{cluster(W * 0.5, H * 1.06, side / 1080 * 0.9, [45, 300], 8)}
</svg>'''

CORNER = '''<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 100 100"><defs>
<linearGradient id="go" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0a0"/><stop offset="0.5" stop-color="#ffc233"/><stop offset="1" stop-color="#c46a00"/></linearGradient>
<radialGradient id="gm" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#ff9ec0"/><stop offset="0.5" stop-color="#e0144a"/><stop offset="1" stop-color="#7a0026"/></radialGradient>
<filter id="s"><feGaussianBlur stdDeviation="2"/></filter></defs>
<circle cx="50" cy="54" r="38" fill="#000" opacity="0.4" filter="url(#s)"/>
<path d="M50 8 L62 30 L88 26 L72 48 L88 70 L62 68 L50 92 L38 68 L12 70 L28 48 L12 26 L38 30Z" fill="url(#go)" stroke="#7a3d00" stroke-width="3.5" stroke-linejoin="round"/>
<circle cx="50" cy="49" r="20" fill="#7a3d00"/><circle cx="50" cy="49" r="17" fill="url(#gm)"/>
<path d="M41 42 Q47 35 56 38" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.85"/>
</svg>'''

GLOW = {'ruby': '#ff8fb0', 'sapphire': '#9cc8ff', 'emerald': '#8ff0b8', 'topaz': '#ffe28a', 'amethyst': '#e0a8ff'}

if __name__ == '__main__':
    for name, (o, h, s_, l) in GEMS.items():
        render(gem_svg(o, h, s_, l), name)
        render(glow_wrap(gem_svg(o, h, s_, l, extra=line_overlay(False)), GLOW[name]), name + '_h')
        render(glow_wrap(gem_svg(o, h, s_, l, extra=line_overlay(True)), GLOW[name]), name + '_v')
    render(rainbow_svg(), 'rainbow')
    render(SPARK, 'spark'); render(DOT, 'dot'); render(HAND, 'hand'); render(RING, 'ring')
    render(rays_svg(), 'rays'); render(star_svg(True), 'star'); render(star_svg(False), 'star_off'); render(CONFETTI, 'confetti')
    render(ribbon_svg(), 'ribbon'); render(CORNER, 'corner')
    for (w, h, n) in [(1080, 1920, 'bg_p'), (1920, 1080, 'bg_l')]:
        p_ = os.path.join(OUT, n + '.svg'); open(p_, 'w').write(bg_svg(w, h))
        subprocess.run(['rsvg-convert', '-f', 'png', '-o', os.path.join(OUT, n + '.png'), p_], check=True); os.remove(p_)
        from PIL import Image as _I; im = _I.open(os.path.join(OUT, n + '.png')).convert('RGB'); im.save(os.path.join(OUT, n + '.jpg'), quality=82); os.remove(os.path.join(OUT, n + '.png'))
    render(text_svg(760, 250, [('CRYSTAL', 105, 104), ('CASCADE', 220, 104)], [(0, '#fff7c2'), (0.5, '#ffd23f'), (1, '#ff8a00')], '#4a1590', 22), 'logo')
    render(text_svg(620, 120, [('LEVEL COMPLETE', 84, 68)], [(0, '#ffffff'), (1, '#ffe7f0')], '#7a0a33', 16), 'txt_win')
    render(text_svg(620, 120, [('SO CLOSE!', 84, 76)], [(0, '#ffffff'), (1, '#ffe7f0')], '#7a0a33', 16), 'txt_lose')
    print(sorted(os.listdir(OUT)))
