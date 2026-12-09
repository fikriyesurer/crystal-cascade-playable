"""Turns the Vite build into a finished ad build: python3 tools/build.py <network> <A|B>"""
import os, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from finalize import finalize

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STORE = {
    'android': 'https://play.google.com/store/apps/details?id=com.fprimestudio.crystalcascade',
    'ios': 'https://apps.apple.com/app/id0000000000',
}


def build(net, var):
    src = os.path.join(ROOT, 'dist', 'variant_' + var, 'index.html')
    if not os.path.exists(src):
        subprocess.run(['npx', 'vite', 'build'], cwd=ROOT, check=True,
                       env={**os.environ, 'VARIANT': var}, capture_output=True)
    return finalize(open(src, encoding='utf-8').read(), net, STORE, debug=False)


if __name__ == '__main__':
    net, var = sys.argv[1], (sys.argv[2] if len(sys.argv) > 2 else 'A').upper()
    html = build(net, var)
    out = os.path.join(ROOT, 'build', net + '_' + var, 'index.html')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, 'w', encoding='utf-8').write(html)
    print(out, len(html) // 1024, 'KB')
