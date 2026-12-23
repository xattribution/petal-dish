// Public entry of the geometry code: what the app's engine, the scripts and the tests import. It holds no code of its own;
// modules inside src/ import from the module that defines a name.
//   datums.js          rear surface, hub and root heights, holes and seats, ring boundaries
//   orient.js          side print, rim support placement, first fit on the bed
//   flange.js          seam flanges with their stations and holes
//   petal.js           one petal
//   hub.js             the hub
//   plan.js            petal and ring count for a printer
//   memo.js            what one build keeps for the next
//   seams.js           seam stations and per-joint hardware on the assembled dish
//   stiffeners.js, rim-support.js            rim band and ribs, breakaway support
//   coupons.js         test prints
//   hardware.js        bolt lengths and the hardware list
//   ../build.js        the whole model
//   ../largest-dish.js the largest dish for a number of plates
export { defaults, limits, SEAM_BOLT, seamBolt, JOINT, validate } from '../core/params.js';
export { binarySTL, volume, packedPlateMesh, bounds, printMesh, rotateBed, zAt, packAll } from '../core/mesh.js';
export {
  ROOT,
  rootHole,
  mountHole,
  backZ,
  rearDrop,
  rootBottom,
  hubFace,
  hubSeatFloor,
  rootSeatFloor,
  rowBounds,
} from './datums.js';
export { printZ, sidePrint } from './orient.js';
export { panelSolid } from './petal.js';
export { hubEdge, hubTop, hubSolid } from './hub.js';
export { petalFootprints, estimatePlates, plan } from './plan.js';
export { stationFrame } from './seams.js';
export { sectorGauge, connectionCoupon } from './coupons.js';
export { hubMountGrip, mountGrip, mountScrew, rootScrew, hardwareSchedule } from './hardware.js';
export { build } from '../build.js';
export { largestDish } from '../largest-dish.js';
