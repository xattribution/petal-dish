// The second reflectors that hang under the crown on one M4 screw: the collector's bowl and the Cassegrain secondary.
import { cylinder, revolve } from '../core/solid.js';
// The blind pocket for a short M4 insert in the middle of their flat backs.
export const POCKET = { radius: 2.8, depth: 7 };
// Collector bowl back, as [r, z] from the vertex out to the rim: the reflecting face plus `wall`, never shallower than
// 45° (it is the underside in print), capped by the flat top at z = top that sits on the bed.
export function bowlBack(front, wall, top) {
  const back = new Array(front.length);
  back[front.length - 1] = front.at(-1)[1] + wall;
  for (let i = front.length - 2; i >= 0; i--)
    back[i] = Math.max(front[i][1] + wall, back[i + 1] + (front[i + 1][0] - front[i][0]));
  const rear = [];
  for (let i = 0; i < front.length; i++) {
    rear.push([front[i][0], Math.min(back[i], top)]);
    if (i < front.length - 1 && back[i] > top && back[i + 1] < top) {
      const k = (back[i] - top) / (back[i] - back[i + 1]);
      rear.push([front[i][0] + k * (front[i + 1][0] - front[i][0]), top]);
    }
  }
  return rear;
}
// The bowl's flat back stands this far above its vertex, for the insert, and is at least this far across.
export const BOWL = { wall: 3, top: 10, flat: 18 };
// Its back in its own frame, as [r, z] from the axis out to the rim: the flat top, wide enough for the crown to stand on,
// then down at 45 degrees or steeper.
export function bowlRear(bowl) {
  const front = bowl.profile.map(([r, z]) => [r, z - bowl.vertex]),
    rear = bowlBack(front, BOWL.wall, BOWL.top),
    flat = Math.min(BOWL.flat, bowl.radius),
    at = (r) => {
      for (let i = 1; i < rear.length; i++)
        if (rear[i][0] >= r) {
          const [r0, z0] = rear[i - 1],
            [r1, z1] = rear[i];
          return z0 + ((z1 - z0) * (r - r0)) / (r1 - r0 || 1);
        }
      return rear.at(-1)[1];
    };
  if (at(flat) > BOWL.top - 0.01) return rear;
  return [[0, BOWL.top], [flat, BOWL.top], [flat, at(flat)], ...rear.filter(([r]) => r > flat + 0.01)];
}
// Gregorian collector bowl, in its own frame (z along the dish axis, origin at the vertex). It prints on its flat top,
// reflecting face up, so it needs no supports.
export function bowlBody(bowl) {
  const front = bowl.profile.map(([r, z]) => [r, z - bowl.vertex]);
  return revolve([...front, ...bowlRear(bowl).reverse()], 160).subtract(
    cylinder([0, 0, BOWL.top - POCKET.depth], [0, 0, BOWL.top + 1], POCKET.radius, 32),
  );
}
