// Seam flanges: where they run on a petal, and one flange's solids: the wall with its gusset, and at each fastening
// station the bolt holes and seats, clip ridges and grooves, or wedge-key slots. petal.js joins them to the shell.
import { CLIP, boltY, usesWedges, seamHoles, seamBolt } from '../core/params.js';
import { cylinder, hullPoints, loft } from '../core/solid.js';
import { wedgeStation, wedgeSeat, wedgeRegister } from './wedge-key.js';
import { rimReach } from './stiffeners.js';
import { backZ, rowBounds } from './datums.js';
const PI = Math.PI,
  TAU = 2 * PI;
// The detent axis sits outside the wall so the clip's bump reaches exactly the detent depth into the wall.
const detentX = (d) => CLIP.wall + CLIP.detentR - d;
// Station span of a radial seam with clips, levers or wedge keys: with a rim band, the last station keeps clear of the
// band by its hardware's size (clip and fingers, lever or wedge), so the stations of a long seam move a little toward the
// hub. The station count stays as it was; only a seam too short to keep the stations 30 mm apart loses one.
function rimSpan(p, frame, start, end, ramp, count) {
  let span = end - start - ramp;
  const { o } = frame;
  if (!p.rimBand || o[0] !== 0 || o[1] !== 0 || end < p.diameter / 2 - 1.5) return [span, count];
  const keep = rimReach(p) + (p.seamJoint === 4 ? 18 : p.seamJoint === 3 ? 14 : 10),
    last = (sp, c) => start + ramp + (sp * (c - 0.5)) / c;
  let c = count;
  for (;;) {
    let sp = span;
    while (sp > 8 && last(sp, c) > end - keep) sp -= 0.5;
    if (c === 1 || sp / c >= 30) return [sp, c];
    c--;
  }
}
// Bolts on a radial seam: evenly spaced, at most BOLT_PITCH apart, from close to the inner end to close to the outer one.
// The free edge past the last bolt is where a petal's angle error and lifted corners show, so that one sits as near the
// rim as its nut and washer allow beside the rim band's foot; at a ring joint, 22 mm (30 mm where four petals meet at one
// corner) lets a nut driver or a wrench past the ring flange's gusset.
// rampEnd: where the upper flange reaches its full depth D (0 on the root boss); the first bolt waits until the wall is
// deep enough to carry its whole washer.
const BOLT_PITCH = 60;
const washerR = (p) => (p.seamBolt === 4 ? 4.5 : 3.5);
function boltStations(p, start, end, rampEnd, D) {
  const washer = washerR(p),
    first = start + Math.max(20, washer + (rampEnd * (7 + washer)) / (D - 0.5)),
    last =
      end -
      (end < p.diameter / 2 - 1.5 ? (p.staggerRings ? 22 : 30) : p.rimBand ? rimReach(p) + seamBolt(p).seatR + 4 : 12);
  // A short inner seam has no room for two washers and a nut driver side by side: one bolt in the middle.
  if (last - first < 2 * washer + 2) return [(first + last) / 2];
  const count = Math.max(2, Math.ceil((last - first) / BOLT_PITCH - 1e-9) + 1);
  return Array.from({ length: count }, (_, i) => first + ((last - first) * i) / (count - 1));
}
// Integral edge flange: a wall square to the seam, joined to the shell by a 4 mm fillet on the bed-side edge and a full
// 45° gusset on the upper one (see plain below for the exception), with solid screw pads.
// With a faceted rear, the facet grid is snapped in each petal's own frame; on staggered rings the two halves of a ring
// seam come from petals turned pi/n apart, so each takes the lower of the two rear surfaces (bz): both then compute the
// same station levels and tilts.
export function flange(p, frame, start, end, male, h, overlap = 0) {
  const { o, e, v } = frame,
    point = (s, t, z) => [o[0] + s * e[0] + t * v[0], o[1] + s * e[1] + t * v[1], z],
    tw = p.rearStyle && (o[0] || o[1]) ? -2 * Math.atan2(o[1], o[0]) : 0,
    bz = (x, y) =>
      tw
        ? Math.min(backZ(x, y, p), backZ(Math.cos(tw) * x - Math.sin(tw) * y, Math.sin(tw) * x + Math.cos(tw) * y, p))
        : backZ(x, y, p),
    back = (s) => {
      const q = point(s, 0, 0);
      return bz(q[0], q[1]);
    },
    backT = (s, t) => {
      const q = point(s, t, 0);
      return bz(q[0], q[1]);
    };
  // Station height. With clips, drop it by the shell's slope across the clip so the jaws clear the shell everywhere.
  // With clips the station is tilted to follow the shell along the seam; it drops only for the shell's slope across the seam.
  // A bolt sits 7 mm below the shell. At a ring joint of a deep dish the shell comes down toward the nut on the hub side,
  // so the bolt drops until the nut's far corner clears it; `across` is the slope there, the same for both flanges. Both
  // reach past the washer; on the rim side the lower edge rises with the shell over the 5 mm to the washer.
  const across = Math.hypot(o[0], o[1]) / (2 * p.diameter * p.fd),
    SB = seamBolt(p),
    drop = Math.max(7, across * (5.8 + 0.8 * p.seamBolt) + (SB.driver / Math.sqrt(3)) * Math.hypot(1, across) + 0.2);
  const tilt = (s) => (p.seamJoint ? Math.atan((back(s + 1) - back(s - 1)) / 2) : 0),
    level = (s) =>
      p.seamJoint
        ? back(s) -
          (7 + Math.max(0, CLIP.top + 0.25 - 7 + (Math.abs(backT(s, 1) - backT(s, -1)) / 2) * 7.6)) / Math.cos(tilt(s))
        : back(s) - drop;
  const frameAt = (s) => {
      const z = level(s),
        a = tilt(s),
        c = Math.cos(a),
        sn = Math.sin(a);
      return (X, Y, U) => point(s + U * c - Y * sn, X, z + U * sn + Y * c);
    },
    hy = boltY(p);
  // The upper flange of a radial seam starts thin at a ring joint and reaches its full depth D at rampEnd past the start.
  const radial = o[0] === 0 && o[1] === 0,
    rampEnd = Math.min((end - start) / 4, (20 * Math.sin(PI / 3)) / Math.sin(2 * h)),
    mid = (start + end) / 2,
    cs = 0,
    W = p.seamJoint ? CLIP.wall : 3,
    // Bolted radial seams with up to 8 petals: the upper wall leans at most 45° in the side print, so it needs no gusset
    // under it, and both edges of the petal get one section, 17 mm deep with a small fillet. Ring seams stay near 14 mm:
    // 17 mm would spread the nested petals of a two-ring dish onto one more plate.
    plain = !p.seamJoint && radial && Math.round(PI / h) <= 8,
    D = plain
      ? 17
      : p.seamJoint
        ? 14 + ((sl) => Math.max(0, 5 * sl + 7.6 * Math.abs(sl)))((backT(mid, 1) - backT(mid, -1)) / 2)
        : Math.max(14, drop + washerR(p) + 0.5 + 5 * Math.max(0, across * Math.sign(o[0] * v[0] + o[1] * v[1]))),
    dAt = (s) => (male && radial && !frame.onBoss ? Math.min(D, 0.5 + ((s - start) * (D - 0.5)) / rampEnd) : D);
  const evenly = () => {
    const ramp = p.seamJoint && radial ? rampEnd + 6 : 0,
      length = end - start - ramp,
      [span, count] = rimSpan(
        p,
        frame,
        start,
        end,
        ramp,
        p.seamJoint
          ? Math.max(1, Math.min(Math.round(length / 40), Math.floor(length / 34)))
          : 2 * Math.max(1, Math.ceil(length / 240)),
      );
    return Array.from({ length: count }, (_, i) => start + ramp + (span * (i + 0.5)) / count);
  };
  const stations = !p.seamJoint && radial ? boltStations(p, start, end, frame.onBoss ? 0 : rampEnd, D) : evenly();
  const profile = (s) => {
    const d = dAt(s);
    const outline =
      male && !plain
        ? [
            [cs, -d],
            [W, -d],
            [W + d, 0],
            [W + d, 0.5],
            [cs, 0.5],
          ]
        : [
            // from the inner corner of the fillet: loft fans each end face from its first point, which must see all others
            [W, -4],
            [W + 4, 0],
            [W + 4, 0.5],
            [cs, 0.5],
            [cs, -d],
            [W, -d],
          ];
    return outline.map(([t, z]) => {
      const q = point(s, t, 0);
      return point(s, t, backZ(q[0], q[1], p) + z);
    });
  };
  const count = Math.max(2, Math.ceil((end - start + 2 * overlap) / p.resolution)),
    rings = Array.from({ length: count + 1 }, (_, i) =>
      profile(start - overlap + ((end - start + 2 * overlap) * i) / count),
    );
  let body = loft(rings);
  const ends = [];
  // An end face whose outward normal (along ±e) points down more than 45° in the side print is cut back at the smallest
  // angle toward print-up that fixes it (the male flange's thin ramped start on the upper side, for example).
  {
    const uu = e[0] * Math.sin(h) + e[1] * Math.cos(h),
      ut = v[0] * Math.sin(h) + v[1] * Math.cos(h),
      sv = ut < 0 ? -1 : 1;
    for (const [sEnd, dir] of [
      [start - overlap, -1],
      [end + overlap, 1],
    ]) {
      if (dir * uu >= -0.68) continue;
      let a = 0;
      while (a < 1.2 && dir * uu * Math.cos(a) + Math.abs(ut) * Math.sin(a) < -0.68) a += 0.01;
      const n = [
          dir * e[0] * Math.cos(a) + sv * v[0] * Math.sin(a),
          dir * e[1] * Math.cos(a) + sv * v[1] * Math.sin(a),
          0,
        ],
        P = point(sEnd, sv < 0 ? W + dAt(sEnd) + 1 : 0, 0);
      ends.push([n.map((x) => -x), -(n[0] * P[0] + n[1] * P[1])]);
    }
    for (const plane of ends) body = body.trim(...plane);
  }
  const prism = (s0, s1, t0, t1, z0, z1) =>
    loft(
      [s0, s1].map((s) =>
        [
          [t0, z0],
          [t1, z0],
          [t1, z1],
          [t0, z1],
        ].map(([t, z]) => point(s, t, z)),
      ),
    );
  const cuts = [];
  // Print-up in this flange's frame: faces whose normal is -sg·e point down; psi tilts them to 45° or better.
  const upU = e[0] * Math.sin(h) + e[1] * Math.cos(h),
    upT = v[0] * Math.sin(h) + v[1] * Math.cos(h),
    sg = upU < 0 ? -1 : 1;
  let psi = 0;
  for (let d = 0; d <= 60; d++) {
    const ok = [d, -d].find((x) => -Math.abs(upU) * Math.cos((x * PI) / 180) - upT * Math.sin((x * PI) / 180) >= -0.68);
    if (ok !== undefined) {
      psi = (ok * PI) / 180;
      break;
    }
  }
  // Teardrop roof for a bolt hole along t at station s, (u, w) cross-section: the apex points to print-up projected into
  // that section (cos(tilt)·upU along u, -sin(tilt)·upU along w), so tilted clip stations print without support too.
  const roofToward = (r, s) => {
    const a = tilt(s),
      du = Math.cos(a) * upU,
      dw = -Math.sin(a) * upU,
      l = Math.hypot(du, dw),
      c = l > 1e-9 ? du / l : 1,
      sn = l > 1e-9 ? dw / l : 0;
    return [
      [-r * 0.707, -r * 0.707],
      [r * 0.707, -r * 0.707],
      [r * Math.SQRT2, 0],
      [r * 0.707, r * 0.707],
      [-r * 0.707, r * 0.707],
    ].map(([x, y]) => [c * x - sn * y, sn * x + c * y]);
  };
  const pw = SB.padW,
    padPoly = (s) => [
      [s - sg * (pw - 5 * Math.tan(psi)), 0],
      [s + sg * (pw + 2), 0],
      [s + sg * (pw + 2), 3],
      [s + sg * pw, 5],
      [s - sg * pw, 5],
    ];
  const padCount = count,
    padEnvelope = p.seamJoint
      ? null
      : loft(
          Array.from({ length: padCount + 1 }, (_, i) => {
            const ss = start - overlap + ((end - start + 2 * overlap) * i) / padCount;
            return [
              [-0.02, -dAt(ss) + 0.1],
              [5.02, -dAt(ss) + 0.1],
              [5.02, 0.4],
              [-0.02, 0.4],
            ].map(([t, dz]) => {
              const q = point(ss, t, 0);
              return point(ss, t, backZ(q[0], q[1], p) + dz);
            });
          }),
        );
  let pads = null;
  for (const s of stations) {
    const z = level(s),
      F = frameAt(s),
      ct = Math.cos(tilt(s)),
      Yb = (back(s) - dAt(s) - z) * ct,
      Ys = (back(s) - z) * ct;
    if (!p.seamJoint) {
      // A full-depth curved bearing land joins the shell and flange without a notch.
      // Its print-down end keeps the support-safe ramp; the other end blends into
      // the 3 mm wall with a 2 mm chamfer. Bolt/washer datums remain unchanged.
      const pad = loft([-p.diameter, p.diameter].map((zz) => padPoly(s).map(([ss, t]) => point(ss, t, zz)))).intersect(
        padEnvelope,
      );
      pads = pads ? pads.union(pad) : pad;
      body = body.union(pad);
    } else if (usesWedges(p)) {
      // wedge key station: a lug deepens the wall under the slot; the slot runs through the wall (both flanges cut their own)
      const ws = wedgeStation({ F, Yb, upU, upT, tilt: tilt(s) });
      pads = pads ? pads.union(ws.lug) : ws.lug;
      cuts.push(ws.slot);
    } else {
      // two low ridges either side of the clip, from the flange bottom to the shell: a face toward the clip, a flat 1 mm top,
      // and a ramp back to the wall. Each sloped face is as steep as this station's print direction allows (45° or better):
      // print-up along the station's U axis is cos(tilt)·upU, across the wall (t) upT.
      const R = CLIP.ridge,
        u0 = CLIP.width / 2 + CLIP.clear,
        ct = Math.cos(tilt(s)),
        slope = (sign) => {
          let best = -9,
            run = 0;
          for (let a = 0; a <= 80; a++) {
            const r = (a * PI) / 180,
              val = sign * ct * upU * Math.cos(r) + upT * Math.sin(r);
            if (val >= -0.68) return Math.tan(r);
            if (val > best) {
              best = val;
              run = Math.tan(r);
            }
          }
          return run;
        };
      // Where the wall faces down in the side print (the upper flange), a ridge's lowest corner would hang below the wall and
      // start in mid-air; its low-side face leans just far enough (25% margin) that the ridge grows out of the wall instead.
      const Uu = ct * upU,
        low = Uu > 0 ? -1 : 1,
        need = upT < 0 ? Math.min(R.maxRamp, Math.abs(Uu) > 0.05 ? (1.25 * R.h * -upT) / Math.abs(Uu) : R.maxRamp) : 0;
      for (const k of [1, -1]) {
        let run = Math.min(R.maxRamp, R.h * slope(k)),
          lean = Math.min(R.maxRamp, R.h * slope(-k));
        if (k === -low) lean = Math.max(lean, need);
        else run = Math.max(run, need);
        const ridge = loft(
          [Yb + 0.5, Ys - 0.3].map((Y) =>
            [
              [k * u0, W - 0.02],
              [k * (u0 + lean + R.top + run), W - 0.02],
              [k * (u0 + lean + R.top), W + R.h],
              [k * (u0 + lean), W + R.h],
            ].map(([u, t]) => F(t, Y, u)),
          ),
        );
        pads = pads ? pads.union(ridge) : ridge;
      }
    }
    const r = SB.holeR,
      round = Array.from({ length: 24 }, (_, i) => {
        const a = (TAU * i) / 24;
        return [r * Math.cos(a), r * Math.sin(a)];
      });
    const roof = roofToward(r, s);
    const extrude = (poly) => loft([-1, 9].map((t) => poly.map(([u, w]) => F(t, hy + w, u))));
    if (seamHoles(p)) cuts.push(extrude(round).union(extrude(roof)));
  }
  // Flat seats square to the bolt on both sides: the wall/pad face (t = 5) is exposed through the gusset or fillet.
  // Loose nut and washer; nothing captured. Cut from flanges only (panelSolid), so the shell is never opened.
  let seats = null;
  const windows = [];
  for (const s of stations) {
    const z = level(s),
      F = frameAt(s),
      Yb = (back(s) - dAt(s) - z) * Math.cos(tilt(s)),
      R = SB.seatR,
      ring = Array.from({ length: 32 }, (_, i) => {
        const a = (TAU * i) / 32;
        return [R * Math.cos(a), R * Math.sin(a)];
      }),
      roofR = roofToward(R, s);
    // Next to a ring joint the seat runs into the ring flange's gusset. There its far end is a ceiling in the side print,
    // so a bolt seat ends in a point, steeper than 45°.
    const at = (poly, t) => poly.map(([u, w]) => F(t, hy + w, u)),
      bore = (poly) =>
        p.seamJoint
          ? loft([5, 21].map((t) => at(poly, t)))
          : hullPoints([...at(poly, 5), ...at(poly, 21), F(21 + 1.5 * R, hy, 0)]);
    let seat = seamHoles(p) ? bore(ring).union(bore(roofR)) : null;
    if (p.seamJoint) {
      // clip recess
      // the 45° gusset (and the bed-side fillet) is cut clean through over the clip and its ridges; the cut end is tilted (psi) to print without support
      const T = W + D + 2,
        wc = CLIP.width / 2 + CLIP.clear + CLIP.ridge.top + CLIP.ridge.maxRamp + CLIP.ridge.h * 1.7 + 0.6,
        tan = Math.tan(psi),
        wc0 = wc + Math.max(0, tan) * (T - W);
      const slotPoly = [
        [-sg * wc, W],
        [sg * wc0, W],
        [sg * (wc0 - tan * (T - W)), T],
        [-sg * wc, T],
      ];
      windows.push(loft([-30, 25].map((Y) => slotPoly.map(([u, t]) => F(t, Y, u)))));
      if (usesWedges(p)) {
        const a = tilt(s);
        seat = ((x) => (seat ? seat.union(x) : x))(wedgeSeat(F, male, [upT, -Math.sin(a) * upU, Math.cos(a) * upU]));
      } else {
        // the clip's own envelope is also cleared from neighboring flanges (corners where seams meet)
        {
          const e = CLIP.width / 2 + CLIP.clear,
            t1 = W + CLIP.root + 0.8;
          seat = ((x) => (seat ? seat.union(x) : x))(
            loft(
              [-30, 25].map((Y) =>
                [
                  [-e, W],
                  [e, W],
                  [e, t1],
                  [-e, t1],
                ].map(([u, t]) => F(t, Y, u)),
              ),
            ),
          );
        }
        // cylindrical groove across the wall for the clip's bump: 0.1 mm deeper and as wide as the clip plus its clearance
        {
          const w = CLIP.width / 2 + CLIP.clear,
            X = detentX(p.clipDetent);
          cuts.push(cylinder(F(X, CLIP.detentY, -w), F(X, CLIP.detentY, w), CLIP.detentR + 0.1, 64));
        }
        // lead-in chamfer on the wall's bottom edge
        const c = Math.max(0.6, p.clipDetent + 0.2);
        cuts.push(
          loft(
            [-CLIP.width / 2 - CLIP.clear, CLIP.width / 2 + CLIP.clear].map((u) =>
              [
                [W + 0.05, Yb - 0.05],
                [W + 0.05, Yb + c],
                [W - c, Yb - 0.05],
              ].map(([t, Y]) => F(t, Y, u)),
            ),
          ),
        );
      }
    }
    seats = seats ? seats.union(seat) : seat;
  }
  // Wedge keys: the V-register between the stations, ridge on the upper flange (added after the seam-plane trim, `adds`),
  // groove in the bed-side one. Both flanges of a seam compute the same segments: the depth limit uses the shallower of the
  // two walls (a ring seam's walls differ by the shell slope) and the upper flange's ramp on both, and the slot clearance covers a gable on either side.
  const adds = [],
    register = [];
  if (usesWedges(p)) {
    const Dp = 14 + (2.6 * Math.abs(backT((start + end) / 2, 1) - backT((start + end) / 2, -1))) / 2,
      dRef = (s) => (radial && !frame.onBoss ? Math.min(Dp, 0.5 + ((s - start) * (Dp - 0.5)) / rampEnd) : Dp),
      hi = radial && p.rimBand && end >= p.diameter / 2 - 1.5 ? end - rimReach(p) - 3 : end - 5;
    for (const seg of wedgeRegister({
      point,
      back,
      depth: dRef,
      tiltAt: tilt,
      stations,
      tilts: stations.map(tilt),
      range: [start + 5, hi],
      h,
      radial,
      stagger: Boolean(p.staggerRings),
      male,
      upU,
      upT,
    })) {
      // a ridge ends where its wall does, or its lower end would start in mid-air
      if (male) adds.push(ends.reduce((x, plane) => x.trim(...plane), seg.solid));
      else cuts.push(seg.solid);
      register.push({
        s: +seg.s.toFixed(2),
        tilt_deg: +((seg.beta * 180) / PI).toFixed(2),
        length: +seg.length.toFixed(2),
      });
    }
  }
  return {
    body,
    seats,
    windows,
    pads,
    cuts,
    adds,
    male,
    register,
    stations,
    levels: stations.map(level),
    tilts: stations.map(tilt),
    key: mid,
    frame,
    start,
    end,
  };
}
// Every flange on a petal: [frame, start, end, male, half-angle, overlap]. Shared by panelSolid and petalSignature.
export function flangeFrames(p, n, rows, j) {
  const h = PI / n,
    [a, b] = rowBounds(p, n, rows, j),
    R = p.diameter / 2,
    defs = [];
  for (const sign of [-1, 1])
    defs.push([
      {
        o: [0, 0],
        e: [Math.cos(h), sign * Math.sin(h)],
        v: [Math.sin(h), -sign * Math.cos(h)],
        ...(j === 0 ? { onBoss: true } : {}),
      },
      Math.max(63, a / Math.cos(p.staggerRings && j > 0 ? h / 2 : h) + 1),
      Math.min(R, Number.isFinite(b) ? b / Math.cos(p.staggerRings ? h / 2 : h) : R) - 1,
      sign === 1,
      h,
    ]);
  if (p.staggerRings) {
    for (const [r, male] of [
      [a, false],
      [b, true],
    ])
      if ((male && j < rows - 1) || (!male && j > 0))
        for (const t of [-h / 2, h / 2]) {
          const c = Math.cos(t),
            s = Math.sin(t),
            L = r * Math.tan(h / 2);
          defs.push([
            { o: [r * c, r * s], e: [-s, c], v: male ? [-c, -s] : [c, s] },
            -L,
            L,
            male,
            h,
            20 * Math.tan(h / 2) + 1,
          ]);
        }
  } else {
    if (j > 0) defs.push([{ o: [a, 0], e: [0, 1], v: [1, 0] }, -a * Math.tan(h), a * Math.tan(h), false, h]);
    if (j < rows - 1) defs.push([{ o: [b, 0], e: [0, 1], v: [-1, 0] }, -b * Math.tan(h), b * Math.tan(h), true, h]);
  }
  return defs;
}
