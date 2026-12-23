"""docs/joints.png from tmp/joints/scene.json (see render-joints.mjs). Cut faces are filled in a darker tone."""
import json
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VIEWS = json.loads((ROOT / 'tmp/joints/scene.json').read_text())
COLOR = dict(petal=(214, 218, 224), next=(176, 184, 196), screw=(255, 92, 26), key=(52, 60, 76), cap=(96, 116, 158), plate=(124, 146, 190), bolt=(236, 238, 241))
BACK, SS = (250, 250, 251), 2


def render(view, width, height):
    w, h = width * SS, height * SS
    look = np.array(view['look'], float)
    look /= np.linalg.norm(look)  # from the scene toward the eye
    up = np.array([0, 0, 1.0])
    right = np.cross(up, look)
    right /= np.linalg.norm(right)
    basis = np.array([right, np.cross(look, right), look]).T
    image = np.full((h, w, 3), BACK, float)
    depth = np.full((h, w), -np.inf)
    light = np.array([-0.3, 0.45, 0.84])
    light /= np.linalg.norm(light)
    for part in view['parts']:
        v = (np.array(part['v'], float) - view['center']) @ basis
        v[:, :2] *= w / view['span']
        v[:, 0] += w / 2
        v[:, 1] = h / 2 - v[:, 1]
        t = v[np.array(part['f'])]
        world = np.array(part['v'], float)[np.array(part['f'])]
        normal = np.cross(world[:, 1] - world[:, 0], world[:, 2] - world[:, 0])
        normal /= np.maximum(np.linalg.norm(normal, axis=1)[:, None], 1e-12)
        cut = np.abs(normal @ np.array(view['plane'])) > 0.9999 if 'plane' in view else np.zeros(len(t), bool)
        if 'plane' in view:
            at = world.mean(1) @ np.array(view['plane'])
            cut &= np.abs(at - at.min()) < 0.02
        n = normal @ basis
        keep = (n[:, 2] > 0) & (t[:, :, 0].max(1) > 0) & (t[:, :, 0].min(1) < w) & (t[:, :, 1].max(1) > 0) & (t[:, :, 1].min(1) < h)
        for tri, nn, c in zip(t[keep], n[keep], cut[keep]):
            x0, y0 = np.maximum(0, np.floor(tri[:, :2].min(0))).astype(int)
            x1, y1 = np.minimum((w - 1, h - 1), np.ceil(tri[:, :2].max(0))).astype(int)
            if x1 < x0 or y1 < y0:
                continue
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tri
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9:
                continue
            yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1] + 0.5
            a = ((by - cy) * (xx - cx) + (cx - bx) * (yy - cy)) / d
            b = ((cy - ay) * (xx - cx) + (ax - cx) * (yy - cy)) / d
            z = a * az + b * bz + (1 - a - b) * cz
            box = depth[y0:y1 + 1, x0:x1 + 1]
            hit = (a >= -1e-6) & (b >= -1e-6) & (a + b <= 1 + 1e-6) & (z > box)
            box[hit] = z[hit]
            shade = 0.66 if c else 0.5 + 0.5 * max(0, nn @ light)
            image[y0:y1 + 1, x0:x1 + 1][hit] = np.array(COLOR[part['color']]) * shade
    # outlines where the depth jumps
    d = np.where(np.isinf(depth), -1e4, depth)
    edge = np.zeros_like(d, bool)
    edge[1:] |= np.abs(np.diff(d, axis=0)) > view['span'] / 90
    edge[:, 1:] |= np.abs(np.diff(d, axis=1)) > view['span'] / 90
    image[edge] *= 0.35
    return Image.fromarray(image.clip(0, 255).astype('uint8')).resize((width, height), Image.LANCZOS)


top = [render(VIEWS['seam'], 760, 560), render(VIEWS['section'], 760, 560)]
low = render(VIEWS['hub'], 1540, 460)
sheet = Image.new('RGB', (1540, 1040), BACK)
sheet.paste(top[0], (0, 0))
sheet.paste(top[1], (780, 0))
sheet.paste(low, (0, 580))
sheet.save(ROOT / 'docs/joints.png', optimize=True)
