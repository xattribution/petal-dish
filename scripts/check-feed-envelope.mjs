// Writes the feed's parts over the whole range of sizes and focal ratios, for the independent checks in
// check-feed-envelope.py: every part as it prints, and as it sits on the dish next to one outer petal.
//   npm run test:feed-envelope
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { build, defaults, binarySTL, bounds, volume } from '../src/dish/geometry.js';
import { feedGeometry } from '../src/feed/feed.js';
import { localPoint } from '../src/core/scene.js';
const folder = 'tmp/feed-envelope';
fs.rmSync(folder, { recursive: true, force: true });
fs.mkdirSync(folder, { recursive: true });
// Layouts whose optics do not work at a size: no room for a second reflector of 56 mm on a 260 mm dish, for a bowl that
// hides its insert, for a disc that hides its feed.
const REFUSED =
  /exceeds 25%|must be at least 56 mm|over 30% of the dish|inside the hub|narrower cone|cover the mount bolts/;
const summary = [];
function write(id, settings) {
  const cfg = { ...defaults, bedX: 400, bedY: 400, bedZ: 400, packPlates: 0, rimSupport: 0, ...settings };
  try {
    feedGeometry(cfg, { n: 12, rows: 1 });
  } catch (e) {
    // refused on purpose: the message names the setting to change
    assert(e.field, `${id}: ${e.stack}`);
    assert(REFUSED.test(e.message), `${id} should build: ${e.message}`);
    summary.push({ id, status: 'rejected', reason: e.message });
    return;
  }
  const m = build(cfg),
    feed = m.parts.filter((p) => p.kind === 'feed'),
    // one leg, its petal and everything in the middle: the other legs stand the same way
    angle = m.feed.legs[0].angle,
    near = (i) => Math.abs((i.a ?? 0) - angle) < 1e-9,
    shown = m.instances.filter(
      (i) =>
        (i.part.kind === 'feed' && (!/^feed-leg/.test(i.part.id) || near(i))) ||
        (i.part.kind === 'panel' && i.part.row === m.layout.rows - 1 && near(i)) ||
        i.part.kind === 'hub',
    );
  assert(
    shown.some((i) => i.part.kind === 'panel'),
    `${id}: the first leg stands on a petal`,
  );
  for (const p of feed) {
    assert(volume(p.mesh) > 0, p.id);
    assert(Math.abs(bounds(p.output).min[2]) < 1e-5);
    fs.writeFileSync(`${folder}/${id}-${p.id}.stl`, Buffer.from(binarySTL(p.output)));
  }
  fs.writeFileSync(
    `${folder}/${id}.json`,
    JSON.stringify({
      parameters: m.p,
      feed: m.feed,
      layout: m.layout,
      placed: shown.map((i) => ({ id: i.part.id, v: i.part.mesh.v.map((q) => localPoint(i, q)), f: i.part.mesh.f })),
    }),
  );
  summary.push({ id, status: 'built' });
  console.log('PASS envelope build', id, `${m.feed.leg.angle.toFixed(1)} degrees, ${m.feed.leg.pieces} pieces`);
}
for (const diameter of [260, 400, 600, 800, 1200])
  for (const fd of [0.25, 0.3, 0.42, 0.6, 0.8])
    for (const feedMode of fd === 0.25 || fd === 0.8 ? [1, 2] : [1, 2, 3, 4])
      write(`${diameter}-${fd}-${feedMode}`, {
        diameter,
        fd,
        feedMode,
        feedLegs: diameter === 400 || diameter === 800 ? 3 : 0,
        sectors: diameter === 400 || diameter === 800 ? 12 : 0,
        frequencyGHz: 12.2,
        collectorAngle: fd > 0.5 ? 20 : 25,
      });
// The ends of what the settings allow.
[
  { feedMode: 1, thickness: 1.6, rimDepth: 8, resolution: 10 },
  { feedMode: 1, thickness: 6, rimDepth: 30, rimLip: 3 },
  { feedMode: 1, fd: 0.25, thickness: 6, rearStyle: 1 },
  { feedMode: 1, fd: 0.8, feedOuter: 60, phaseOffset: -150, bedX: 220, bedY: 220 },
  { feedMode: 1, fd: 0.8, phaseOffset: 100 },
  { feedMode: 1, diameter: 260, fd: 0.8, phaseUnits: 1, phaseOffset: -5, frequencyGHz: 10, feedOuter: 16 },
  { feedMode: 1, feedCollar: 0, feedLegs: 4, bedX: 160, bedY: 160 },
  { feedMode: 2, fd: 0.8, autoSecondary: 0, secondaryPosition: 0.85 },
  { feedMode: 2, fd: 0.6, frequencyGHz: 20, sectors: 16 },
  { feedMode: 3, collectorDiameter: 57, diameter: 500, frequencyGHz: 12.2 },
  { feedMode: 3, collectorDiameter: 8, diameter: 300 },
  { feedMode: 4, diameter: 1000, frequencyGHz: 12.2, feedOuter: 24, bedX: 220, bedY: 220, bedZ: 230 },
].forEach((settings, i) => write(`edge-${i}`, settings));
fs.writeFileSync(`${folder}/summary.json`, JSON.stringify(summary, null, 2));
const count = (status) => summary.filter((x) => x.status === status).length;
console.log('PASS', count('built'), 'built,', count('rejected'), 'refused because of their optics');
