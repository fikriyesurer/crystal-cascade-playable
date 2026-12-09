"""Network packaging for the playables.

One finished build (AdKit already compiled for the target network) goes in, an upload-ready
package for that network comes out:
  - embedded PNG/JPEG images re-encoded to WebP when that is smaller
  - network SDK tags / meta tags added (Google Exit API, TikTok Playable SDK)
  - large scripts deflate-packed when the network's single-file limit would be exceeded (Meta: 2 MB)
  - written as a single HTML file or as the ZIP layout the network expects
"""
import base64, io, json, os, re, zipfile, zlib

KB = 1024
MB = 1024 * 1024
FFLATE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'node_modules', 'fflate', 'umd', 'index.js')
EXITAPI = 'https://tpc.googlesyndication.com/pagead/gadgets/html5/api/exitapi.js'
TIKTOK_SDK = 'https://sf16-muse-va.ibytedtos.com/obj/union-fe-nc-i18n/Playable/sdk/Playable-sdk.js'

# kind: html = one self-contained file; zip = archive
# limit: hard limit of the uploaded file (bytes); html_limit: limit of the html file inside a zip
NETWORKS = {
    'applovin':   {'label': 'AppLovin',          'kind': 'html', 'limit': 5 * MB, 'cta': 'mraid.open'},
    'unity':      {'label': 'Unity Ads',         'kind': 'html', 'limit': 5 * MB, 'cta': 'mraid.open'},
    'ironsource': {'label': 'ironSource',        'kind': 'html', 'limit': 5 * MB, 'cta': 'mraid.open'},
    'google':     {'label': 'Google Ads (UAC)',  'kind': 'zip',  'limit': 5 * MB, 'cta': 'ExitApi.exit()'},
    'meta':       {'label': 'Meta',              'kind': 'html', 'limit': 2 * MB, 'cta': 'FbPlayableAd.onCTAClick()'},
    'moloco':     {'label': 'Moloco',            'kind': 'html', 'limit': 5 * MB, 'cta': 'FbPlayableAd.onCTAClick()'},
    'mintegral':  {'label': 'Mintegral',         'kind': 'zip',  'limit': 5 * MB, 'cta': 'window.install()'},
    'tiktok':     {'label': 'TikTok / Pangle',   'kind': 'zip',  'limit': 5 * MB, 'cta': 'window.openAppStore()'},
}
NO_MRAID = {'google', 'meta', 'moloco', 'mintegral', 'tiktok'}


# ---------- images ----------
def webp_images(html, quality=84):
    """Re-encode embedded PNG/JPEG data URIs as WebP when it saves space. Returns (html, saved_bytes)."""
    from PIL import Image
    saved = [0]
    def rep(m):
        raw = base64.b64decode(m.group(2))
        try:
            im = Image.open(io.BytesIO(raw)); im.load()
            if im.mode not in ('RGB', 'RGBA'): im = im.convert('RGBA' if 'A' in im.getbands() or 'transparency' in im.info else 'RGB')
            o = io.BytesIO(); im.save(o, 'WEBP', quality=quality, method=6, alpha_quality=90)
            w = o.getvalue()
        except Exception:
            return m.group(0)
        if len(w) >= len(raw) * 0.92: return m.group(0)
        saved[0] += len(raw) - len(w)
        return 'data:image/webp;base64,' + base64.b64encode(w).decode()
    html = re.sub(r'data:image/(png|jpeg);base64,([A-Za-z0-9+/=]+)', rep, html)
    return html, saved[0]


# ---------- script packing ----------
def pack_scripts(html, min_len=300 * KB):
    """Deflate large inline scripts; a tiny loader inflates and runs them in order at load time.
    The AdKit script stays plain text so the network's CTA call remains visible to their validators."""
    big = [m for m in re.finditer(r'<script>(.*?)</script>', html, re.S) if len(m.group(1)) >= min_len and 'AdKit=' not in m.group(1)[:400]]
    if not big: return html, 0
    before = len(html)
    for m in reversed(big):
        blob = base64.b64encode(zlib.compress(m.group(1).encode('utf-8'), 9)).decode()
        html = html[:m.start()] + '<script>__unpack("' + blob + '")</script>' + html[m.end():]
    loader = open(FFLATE).read().strip()
    loader += (';function __unpack(b){var s=atob(b),u=new Uint8Array(s.length);for(var i=0;i<s.length;i++)u[i]=s.charCodeAt(i);'
               'var e=document.createElement("script");e.text=new TextDecoder().decode(fflate.unzlibSync(u));'
               '(document.head||document.documentElement).appendChild(e);}')
    i = html.index('<script>__unpack(')
    html = html[:i] + '<script>' + loader + '</script>' + html[i:]
    return html, before - len(html)


# ---------- network tags ----------
VOID = {'meta', 'link', 'br', 'img', 'input', 'hr', 'source', 'area', 'base', 'col', 'embed', 'param', 'track', 'wbr'}
def explicit_end_tags(html):
    """Google's validator rejects self-closing tags (<path/>): void tags lose the slash, others get an end tag."""
    def rep(m):
        tag = m.group(1)
        return '<%s%s>' % (tag, m.group(2)) if tag.lower() in VOID else '<%s%s></%s>' % (tag, m.group(2), tag)
    # only real markup, never inside scripts
    parts = re.split(r'(<script\b.*?</script>|<style\b.*?</style>)', html, flags=re.S)
    for k in range(0, len(parts), 2):
        parts[k] = re.sub(r'<([a-zA-Z][\w:-]*)((?:\s+[^<>]*?)?)\s*/>', rep, parts[k])
    return ''.join(parts)

def network_tags(html, net):
    if net == 'google':
        html = explicit_end_tags(html)
        tags = '<meta name="ad.orientation" content="portrait,landscape"><script type="text/javascript" src="%s"></script>' % EXITAPI
        html = html.replace('</head>', tags + '</head>', 1)
    elif net == 'tiktok':
        # the SDK has to be loaded before the creative's own scripts
        i = html.index('<script')
        html = html[:i] + '<script src="%s"></script>' % TIKTOK_SDK + html[i:]
    return html


# ---------- packaging ----------
def build_package(html, game, net, outdir):
    """Optimise + adapt + write. Returns a dict describing what was written."""
    cfg = NETWORKS[net]
    html, img_saved = webp_images(html)
    html = network_tags(html, net)
    html_limit = int(cfg['limit'] * 0.98) if cfg['kind'] == 'html' else int(cfg['limit'] * 1.2)
    packed = 0
    if len(html.encode()) > html_limit:
        html, packed = pack_scripts(html)
    os.makedirs(outdir, exist_ok=True)
    for f in os.listdir(outdir):
        os.remove(os.path.join(outdir, f))
    data = html.encode('utf-8')
    name = {'crystal_a': 'CrystalCascadeA', 'crystal_b': 'CrystalCascadeB'}.get(game, game)
    if cfg['kind'] == 'html':
        path = os.path.join(outdir, 'index.html'); open(path, 'wb').write(data)
    else:
        path = os.path.join(outdir, '%s_%s.zip' % (name, net))
        with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            if net == 'mintegral':
                z.writestr('%s/%s.html' % (name, name), data)            # Name.zip -> Name/Name.html
            else:
                z.writestr('index.html', data)
            if net == 'tiktok':
                z.writestr('config.json', json.dumps({'playable_orientation': 0}))   # 0 = portrait + landscape
        open(os.path.join(outdir, 'index.html'), 'wb').write(data)       # unzipped copy for local testing
    return {'game': game, 'net': net, 'path': path, 'bytes': os.path.getsize(path), 'html_bytes': len(data),
            'img_saved': img_saved, 'packed': packed, 'limit': cfg['limit'], 'kind': cfg['kind']}
