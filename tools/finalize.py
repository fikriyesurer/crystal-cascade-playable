"""Finishing step for one ad network: inject AdKit, set store links, strip the QA hook, minify."""
import os, re, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ADKIT = os.path.join(ROOT, 'adkit')


def esb(code, loader):
    args = ['npx', 'esbuild', '--loader=' + loader, '--log-level=warning', '--legal-comments=none', '--minify']
    if loader == 'js':
        args.append('--target=es2017')
    r = subprocess.run(args, input=code, capture_output=True, text=True, cwd=ROOT)
    if r.returncode:
        raise SystemExit(r.stderr[-2000:])
    return r.stdout.strip()


def finalize(html, network, store, debug=False, minify=True):
    ak = open(os.path.join(ADKIT, 'adkit.js'), encoding='utf-8').read().replace('__NETWORK__', network)
    css = open(os.path.join(ADKIT, 'adkit.css'), encoding='utf-8').read()
    # the scene switches to the end card with state='end' -> report it (Mintegral gameEnd, analytics)
    html = re.sub(r"state\s*=\s*'end'\s*;", "state='end';AdKit.end();", html)
    html = html.replace('__STORE_ANDROID__', store['android']).replace('__STORE_IOS__', store['ios'])
    html = html.replace('</head>', '<style>' + css + '</style>\n</head>', 1)
    i = html.index('<script')
    html = html[:i] + '<script>' + ak + '</script>\n' + html[i:]
    if not debug:
        html = re.sub(r'window\.__dbg\s*=', 'void ', html)
    if minify:
        def js(m):
            body = m.group(2)
            if len(body) < 40:
                return m.group(0)
            return m.group(1) + esb(body, 'js') + '</script>'
        html = re.sub(r'(<script>)(.*?)</script>', js, html, flags=re.S)
        html = re.sub(r'(<style>)(.*?)</style>', lambda m: '<style>' + esb(m.group(2), 'css') + '</style>', html, flags=re.S)
        html = re.sub(r'>\s+<', '><', html)
    return html
