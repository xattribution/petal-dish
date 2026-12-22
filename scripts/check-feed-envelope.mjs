// Export a reproducible size/focal-ratio sweep for independent mesh checks.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { build, defaults, binarySTL, bounds, volume } from '../src/dish/geometry.js';
import { feedGeometry, feedDatum } from '../src/feed/feed.js';
const folder = 'tmp/feed-envelope';
fs.mkdirSync(folder, { recursive: true });
// No room for a second reflector of 56 mm on a 260 mm dish, and rods over 1 m at 1200 mm with a long focus.
const REFUSED = ['260-0.3-2', '260-0.42-2', '260-0.6-2', '260-0.8-2', '1200-0.8-1', '1200-0.8-2'];
const edgesOnly = process.argv.includes('--edges-only');
const summary = edgesOnly
  ? JSON.parse(fs.readFileSync(`${folder}/summary.json`)).filter((x) => !x.id.startsWith('edge-'))
  : [];
if (!edgesOnly)
  for (const diameter of [260, 400, 600, 800, 1200])
    for (const fd of [0.25, 0.3, 0.42, 0.6, 0.8])
      for (const feedMode of [1, 2]) {
        const id = `${diameter}-${fd}-${feedMode}`,
          feedLegs = diameter === 600 || diameter === 1200 ? 4 : 3;
        const cfg = {
          ...defaults,
          diameter,
          fd,
          feedMode,
          feedLegs,
          rodDiameter: diameter === 260 ? 4 : diameter === 800 ? 8 : 6.35,
          bedX: 400,
          bedY: 400,
          bedZ: 400,
          packPlates: 0,
        };
        let screen;
        try {
          screen = feedGeometry(cfg, { n: 12, rows: 1 });
        } catch (e) {
          // refused on purpose: the message names the setting to change, and this combination is known not to work
          assert(e.field, `${id}: ${e.stack}`);
          assert(REFUSED.includes(id), `${id} used to build: ${e.message}`);
          summary.push({ id, diameter, fd, feedMode, status: 'rejected', reason: e.message });
          continue;
        }
        const m = build(cfg),
          parts = m.parts.filter((p) => p.kind === 'feed' || p.spec.feedMount);
        for (const p of parts) {
          assert(volume(p.mesh) > 0, p.id);
          assert(Math.abs(bounds(p.output).min[2]) < 1e-5);
          fs.writeFileSync(`${folder}/${id}-${p.id}.stl`, Buffer.from(binarySTL(p.output)));
        }
        fs.writeFileSync(
          `${folder}/${id}.json`,
          JSON.stringify({
            parameters: cfg,
            feed: m.feed,
            layout: m.layout,
            parts: parts.map((p) => ({ id: p.id, mesh: p.mesh })),
          }),
        );
        summary.push({
          id,
          diameter,
          fd,
          feedMode,
          feedLegs,
          status: 'built',
          angle: screen.rodAngle,
          depth: m.depth,
          cut: screen.cutLength,
        });
        console.log('PASS envelope build', id, 'angle', screen.rodAngle.toFixed(2));
      }
// Extremes that independently exercise stock clearance, four legs and phase offset.
for (const [index, cfg] of [
  { feedMode: 1, rodDiameter: 3.175 },
  { feedMode: 1, rodDiameter: 7.9375 },
  { feedMode: 1, rodDiameter: 12.7 },
  { feedMode: 1, fd: 0.3, rodDiameter: 8, rodClearance: 0.7, feedLegs: 4 },
  { feedMode: 1, fd: 0.8, rodDiameter: 4, rodClearance: 0.15, phaseOffset: 100 },
  { feedMode: 2, fd: 0.6, rodDiameter: 8, rodClearance: 0.7, feedLegs: 4, frequencyGHz: 20 },
  {
    feedMode: 1,
    diameter: 260,
    fd: 0.8,
    phaseUnits: 1,
    phaseOffset: -10,
    frequencyGHz: 10,
    rodDiameter: 8,
    rodClearance: 0.7,
  },
  { feedMode: 1, diameter: 1200, fd: 0.3, rodDiameter: 8, feedLegs: 4, minimumRise: 15.1 },
  {
    feedMode: 1,
    diameter: 260,
    fd: 0.8,
    phaseUnits: 1,
    phaseOffset: -10,
    frequencyGHz: 10,
    rodDiameter: 4,
    rodClearance: 0.15,
  },
  { feedMode: 2, fd: 0.8, autoSecondary: 0, secondaryPosition: 0.85, rodDiameter: 8, rodClearance: 0.7 },
  { feedMode: 1, rearStyle: 1, rodDiameter: 8, rodClearance: 0.7, thickness: 1.6, resolution: 10 },
  { feedMode: 1, rearStyle: 1, rodDiameter: 4, rodClearance: 0.15, thickness: 6, resolution: 2 },
  { feedMode: 1, fd: 0.25, rodDiameter: 8, rodClearance: 0.7, thickness: 6 },
  { feedMode: 1, fd: 0.8, rodDiameter: 4, rodClearance: 0.15, thickness: 1.6 },
].entries()) {
  const { minimumRise, ...settings } = cfg,
    parameters = { ...defaults, ...settings, packPlates: 0, bedX: 400, bedY: 400, bedZ: 400 };
  // the datum can move with the carrier height (rods past the target length start further in), so settle the two together
  if (minimumRise)
    for (let i = 0; i < 8; i++)
      parameters.phaseOffset = parameters.diameter * parameters.fd + 8 - feedDatum(parameters).rear - minimumRise;
  const m = build(parameters),
    id = `edge-${index}`;
  for (const part of m.parts.filter((p) => p.kind === 'feed' || p.spec.feedMount))
    fs.writeFileSync(`${folder}/${id}-${part.id}.stl`, Buffer.from(binarySTL(part.output)));
  fs.writeFileSync(
    `${folder}/${id}.json`,
    JSON.stringify({
      parameters,
      feed: m.feed,
      layout: m.layout,
      parts: m.parts.filter((p) => p.kind === 'feed' || p.spec.feedMount).map((p) => ({ id: p.id, mesh: p.mesh })),
    }),
  );
  summary.push({
    id,
    status: 'built',
    diameter: parameters.diameter,
    fd: parameters.fd,
    feedMode: parameters.feedMode,
    angle: m.feed.rodAngle,
  });
}
fs.writeFileSync(`${folder}/summary.json`, JSON.stringify(summary, null, 2));
console.log(
  'PASS',
  summary.filter((x) => x.status === 'built').length,
  'built;',
  summary.filter((x) => x.status === 'rejected').length,
  'explicitly rejected configurations',
);
