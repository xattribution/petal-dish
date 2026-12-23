"""Independent checks of the parts that check-feed-envelope.mjs writes, with another reader and another Boolean front end:
every part is one closed body that prints without support, the seated parts do not cut into each other, and screws and the
cable get through. Requires numpy, trimesh and manifold3d. Nothing here says anything about loads or signals.
"""
import json, subprocess, sys
from itertools import combinations
from pathlib import Path
import numpy as np
import trimesh

root = Path(__file__).resolve().parents[1]
folder = root / 'tmp/feed-envelope'
LIMIT = 0.3  # mm3 that two seated parts may share: the leg's flat foot on the round rim


def cylinder(a, b, r, sections=32):
    return trimesh.creation.cylinder(radius=r, segment=np.array([a, b], dtype=float), sections=sections)


def shared(a, b):
    if np.any(a.bounds[0] > b.bounds[1]) or np.any(b.bounds[0] > a.bounds[1]):
        return 0.0
    return abs(trimesh.boolean.intersection([a, b], engine='manifold').volume)


built = [x['id'] for x in json.loads((folder / 'summary.json').read_text()) if x['status'] == 'built']
only = sys.argv[1:]
prints, worst = [], (0, '')
for case in built:
    if only and case not in only:
        continue
    data = json.loads((folder / f'{case}.json').read_text())
    p, g = data['parameters'], data['feed']
    parts = [(x['id'], trimesh.Trimesh(x['v'], x['f'], process=False)) for x in data['placed']]
    for name, m in parts:
        assert m.is_watertight and m.is_winding_consistent, (case, name, 'topology')
        assert len(m.split(only_watertight=False)) == 1, (case, name, 'is not one body')
    for (na, a), (nb, b) in combinations(parts, 2):
        if not (na.startswith(('feed', 'secondary')) or nb.startswith(('feed', 'secondary'))):
            continue
        v = shared(a, b)
        worst = max(worst, (v, f'{case}: {na} and {nb}'))
        assert v < LIMIT, (case, na, nb, 'share mm3', v)
    get = dict(parts)
    crown, top = get['feed-crown'], g['crownFace'] + 15.5
    # the screw from the crown's bore into what hangs below it, or the cable of a feed at the focus, through the cap as well
    if g['secondary'] or g['bowl']:
        hung = get.get('secondary-reflector') or get['feed-bowl']
        z = g['secondary']['backZ'] if g['secondary'] else g['bowl']['vertex'] + 10
        assert shared(crown, cylinder([0, 0, z + .01], [0, 0, top + 9], 2, 32)) < .01, (case, 'M4 screw')
        assert shared(hung, cylinder([0, 0, z - 6.9], [0, 0, z + 1], 2.7, 32)) < .01, (case, 'insert')
        seat = g['crownFace'] - g['screw']['pocket'] if g['screw']['pocket'] else g['crownFace'] + 4
        assert shared(crown, cylinder([0, 0, seat + .05], [0, 0, top + 1], 4.5, 32)) < .01, (case, 'washer and head')
    if p['feedMode'] == 1:
        bore = cylinder([0, 0, g['crownFace'] - 40], [0, 0, top + 10], 5.9, 32)
        assert shared(crown, bore) + shared(get['feed-cap'], bore) < .01, (case, 'cable')
    if g['disc']:
        bolt = cylinder([0, 0, g['disc']['faceZ'] - 5], [0, 0, top + 10], 2, 32)
        for name in ('feed-disc', 'feed-index-plate', 'feed-crown', 'feed-cap'):
            assert shared(get[name], bolt) < .01, (case, name, 'pivot bolt')
        nut = cylinder([0, 0, g['crownFace'] - 4.4], [0, 0, g['crownFace'] + 2], 4.5, 32)
        assert shared(crown, nut) < .01, (case, 'lock nut and washer')
    if g['mast']:
        t = g['mast']
        bore = cylinder([0, 0, t['footZ'] - 5], [0, 0, t['cupRim'] + 5], t['cable'] - .05, 32)
        assert sum(shared(m, bore) for n, m in parts if n.startswith('feed-mast')) < .01, (case, 'cable in the mast')
    prints += sorted(str(x) for x in folder.glob(f'{case}-*.stl'))
    print('PASS closed, one body each, seated without cutting in, screws and cable free:', case, flush=True)
print(f'Largest overlap of two seated parts: {worst[0]:.2f} mm3, {worst[1]}')
# in print position: the same scan as for the petals
result = subprocess.run([sys.executable, str(root / 'scripts/check-printability.py'), *prints], capture_output=True, text=True)
print('\n'.join(x for x in result.stdout.splitlines() if not x.startswith('PASS')))
assert result.returncode == 0, 'overhangs'
print('PASS', len(prints), 'print files without support')
