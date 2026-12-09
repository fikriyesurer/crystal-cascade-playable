"""Builds upload-ready packages for every ad network and both variants.

    python3 tools/package.py              # all networks, A and B
    python3 tools/package.py meta B       # one network, one variant

Output: release/Variant_<A|B>/<network>/
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build import ROOT, build
from netpack import NETWORKS, build_package

if __name__ == '__main__':
    nets = [sys.argv[1]] if len(sys.argv) > 1 else list(NETWORKS)
    variants = [sys.argv[2].upper()] if len(sys.argv) > 2 else ['A', 'B']
    for var in variants:
        for net in nets:
            out = os.path.join(ROOT, 'release', 'Variant_' + var, net)
            r = build_package(build(net, var), 'crystal_' + var.lower(), net, out)
            print('%-3s %-11s %5d KB / %5d KB  %s' % (var, net, r['bytes'] // 1024, r['limit'] // 1024, os.path.relpath(r['path'], ROOT)))
