import { CatmullRomCurve3, Quaternion, Vector3 } from 'three';
import { planetRadius } from './terrain.js';

const radians = Math.PI / 180;
const pole = new Vector3(0, 1, 0);

export function direction(latitude, longitude) {
  const lat = latitude * radians;
  const lon = longitude * radians;
  return new Vector3(Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon));
}

export function tangentFrame(up, heading = 0) {
  const reference = Math.abs(up.y) > 0.98 ? new Vector3(0, 0, 1) : pole;
  const forward = reference.clone().projectOnPlane(up).normalize().applyAxisAngle(up, -heading * radians);
  return { forward, right: new Vector3().crossVectors(up, forward) };
}

export function offsetDirection(up, axis, distance, target = new Vector3()) {
  return target.copy(up).multiplyScalar(Math.cos(distance / planetRadius))
    .addScaledVector(axis, Math.sin(distance / planetRadius)).normalize();
}

function curve(points, count) {
  return new CatmullRomCurve3(points).getPoints(count).map(point => point.normalize());
}

function toward(from, to) {
  return to.clone().projectOnPlane(from).normalize();
}

export const plaza = { up: direction(34, -39), width: 0.47, depth: 0.39 };
const north = tangentFrame(plaza.up).forward;
export const villageSpawn = offsetDirection(plaza.up, north, -0.12);
export const signpostUp = plazaPoint(352, 0.25);
const explorerAnchor = new Vector3(0.08, 0.84, 0.5).normalize();
export const villageRotation = new Quaternion().setFromAxisAngle(explorerAnchor, 0.43)
  .multiply(new Quaternion().setFromUnitVectors(villageSpawn, explorerAnchor));

// Bearings are clockwise from north in the plaza's tangent plane.
function plazaPoint(bearing, distance) {
  return offsetDirection(plaza.up, tangentFrame(plaza.up, bearing).forward, distance);
}

function site(id, design, label, bearing, distance, arrival, [width, depth, height], doorOffset = 0) {
  const up = plazaPoint(bearing, distance);
  const forward = toward(up, direction(...arrival));
  const right = new Vector3().crossVectors(up, forward);
  const approach = offsetDirection(up, forward, depth / 2 + 0.21);
  const porch = offsetDirection(up, forward, depth / 2 + 0.06)
    .addScaledVector(right, doorOffset / planetRadius).normalize();
  const trailhead = plazaPoint(bearing, 0.28);
  return {
    id, design, label, name: `the ${design}`, up, forward, right, width, depth, height,
    approach, porch, trailhead,
  };
}

export const landmarks = [
  site('about', 'library', 'About Me', 305, 3.57, [33, -133], [0.76, 0.58, 0.91]),
  site('projects', 'workshop', 'Projects', 32, 3.09, [52, 62], [0.83, 0.59, 0.87], -0.12),
  // Keep the established trail endpoints. The new structure has its own envelope in pavilion-site.js.
  site('personal-info', 'pavilion', 'Personal Info', 219, 3.34, [-35, -82], [0.69, 0.55, 0.93], -0.115),
  site('contact', 'post office', 'Contact', 121, 3.47, [-35, 34], [0.51, 0.43, 0.68], -0.094),
];

export const pond = { up: direction(31, 57), radius: 0.112 };
export const river = curve([
  pond.up, direction(23, 48), direction(16, 32), direction(13, 12), direction(5, -4),
  direction(-8, -12), direction(-21, -3), direction(-34, 8), direction(-45, 3),
  direction(-49, -19), direction(-54, -38), direction(-59, -61),
], 105).map((up, index) => ({
  up,
  width: 0.042 + 0.006 * Math.sin(index * 0.18) - 0.022 * Math.max(0, (index - 89) / 16),
}));

export const bridges = [37, 73].map((index) => {
  const up = river[index].up;
  const along = river[index + 1].up.clone().sub(river[index - 1].up).projectOnPlane(up).normalize();
  const across = new Vector3().crossVectors(up, along).normalize();
  const halfLength = 0.32;
  const halfWidth = 0.163;
  return {
    up, along, across, halfLength, halfWidth,
    laneAcross: Math.sin((halfLength + 0.07) / planetRadius),
    laneAlong: Math.sin((halfWidth - 0.068) / planetRadius),
    near: offsetDirection(up, across, -halfLength), far: offsetDirection(up, across, halfLength),
  };
});

export function bridgeDeckHeight(up) {
  for (const bridge of bridges) {
    const facing = up.dot(bridge.up);
    if (facing < 0.96) continue;
    const x = Math.atan2(up.dot(bridge.across), facing) * planetRadius;
    const z = Math.atan2(up.dot(bridge.along), facing) * planetRadius;
    if (Math.abs(x) <= bridge.halfLength && Math.abs(z) <= bridge.halfWidth) {
      return 0.018 + 0.066 * Math.cos((x / bridge.halfLength) * Math.PI / 2) ** 2;
    }
  }
  return 0;
}

const [library, workshop, pavilion, postOffice] = landmarks;
const [upper, lower] = bridges;

function bridgeEnds(bridge, from) {
  return from.dot(bridge.near) > from.dot(bridge.far) ? [bridge.near, bridge.far] : [bridge.far, bridge.near];
}

const [upperWest, upperEast] = bridgeEnds(upper, plaza.up);
const [lowerWest, lowerEast] = bridgeEnds(lower, plaza.up);
const upperFork = direction(14, -23);
const eastFork = direction(5, 56);

function trail(...points) {
  const bends = points.map(point => Array.isArray(point) ? direction(...point) : point);
  const distance = bends.reduce((total, point, index) => index
    ? total + point.angleTo(bends[index - 1]) * planetRadius : total, 0);
  const sections = bends.length - 1;
  return curve(bends, Math.max(7, Math.ceil(distance * 34 / sections)) * sections);
}

export const villageApproaches = [
  [trail(library.trailhead, plazaPoint(305, 0.7), [50, -76], [48, -99], [31, -119], library.approach)],
  [trail(workshop.trailhead, plazaPoint(36, 0.65), [49, -10], [52, 15], [50, 38], workshop.approach)],
  [trail(pavilion.trailhead, plazaPoint(221, 0.62), [8, -56], [-10, -66], [-23, -72], pavilion.approach)],
  [
    trail(postOffice.trailhead, plazaPoint(119, 0.66), upperFork, [1, -30], [-15, -41], [-29, -32], [-34, -18],
      offsetDirection(lowerWest, lower.across, -0.10), lowerWest),
    trail(lowerEast, offsetDirection(lowerEast, lower.across, 0.10), [-45, 27], postOffice.approach),
  ],
];
export const villageSpokes = villageApproaches.flat();
export const villageLoop = [
  trail(library.approach, [45, -138], [61, -164], [71, 140], [66, 109], [65, 81], [59, 56], workshop.approach),
  trail(workshop.approach, [45, 59], [39, 65], [34, 72], [23, 75], [11, 65], eastFork,
    [-13, 54], [-31, 48], [-42, 43], postOffice.approach),
  trail(postOffice.approach, [-47, 34], [-57, 13], [-67, -18], [-72, -58],
    [-59, -72], [-48, -74], [-40, -74], pavilion.approach),
  trail(pavilion.approach, [-20, -83], [-11, -112], [6, -131], [18, -132], library.approach),
];
export const riversideTrail = [
  trail(upperFork, [12, -16], offsetDirection(upperWest, upper.across, -0.095), upperWest),
  trail(upperEast, offsetDirection(upperEast, upper.across, 0.10), [0, 13], [2, 31], eastFork),
];
const doorPaths = landmarks.map(({ approach, porch }) => trail(approach, porch));
export const paths = [...villageSpokes, ...villageLoop, ...riversideTrail, ...doorPaths];

export function isWater(up, clearance = 0) {
  if (up.dot(pond.up) > Math.cos(pond.radius + clearance)) return true;
  return river.some(point => up.dot(point.up) > Math.cos(point.width + clearance));
}

export function isBridgeLane(up) {
  // Leave room between the walking line and the rails for both planted boots.
  return bridges.some((bridge) => {
    const facing = up.dot(bridge.up);
    return facing > 0.96
      && Math.abs(up.dot(bridge.across)) < bridge.laneAcross
      && Math.abs(up.dot(bridge.along)) < bridge.laneAlong;
  });
}

export function isNearPath(up, stride = 0.05) {
  const edge = Math.cos(stride);
  return paths.some(path => path.some(point => up.dot(point) > edge));
}
