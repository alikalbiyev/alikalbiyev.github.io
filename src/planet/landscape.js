import { CatmullRomCurve3, Vector3 } from 'three';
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

function at(latitude, longitude, heading, width, depth, height) {
  const up = direction(latitude, longitude);
  const { forward, right } = tangentFrame(up, heading);
  return { up, forward, right, width, depth, height, approach: offsetDirection(up, forward, depth / 2 + 0.21) };
}

export const landmarks = [
  { id: 'about', label: 'About Me', name: 'the cottage', ...at(43, -34, 155, 0.66, 0.52, 0.93) },
  { id: 'projects', label: 'Projects', name: 'the workshop', ...at(-16, 38, -55, 0.79, 0.56, 0.87) },
  { id: 'personal-info', label: 'Personal Info', name: 'the library', ...at(-36, -116, 56, 0.71, 0.53, 0.91) },
  { id: 'contact', label: 'Contact', name: 'the post office', ...at(17, 126, -92, 0.48, 0.39, 0.68) },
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

const [cottage, workshop, library, postOffice] = landmarks;
const [upper, lower] = bridges;

function bridgeEnds(bridge, from) {
  return from.dot(bridge.near) > from.dot(bridge.far) ? [bridge.near, bridge.far] : [bridge.far, bridge.near];
}

const [upperWest, upperEast] = bridgeEnds(upper, cottage.up);
const [lowerEast, lowerWest] = bridgeEnds(lower, workshop.up);

export const paths = [
  curve([cottage.approach, direction(32, -26), direction(23, -19), upperWest], 33),
  curve([upperEast, direction(2, 17), direction(-5, 20), workshop.approach], 34),
  curve([workshop.approach, direction(-13, 22), direction(-22, 20), direction(-32, 19), lowerEast], 42),
  curve([lowerWest, direction(-33, -19), direction(-27, -42), direction(-33, -71), direction(-34, -93), library.approach], 68),
  curve([library.approach, direction(-22, -101), direction(-18, -121), direction(-20, -143), direction(-9, -165), direction(4, 170), direction(2, 144), direction(3, 124), direction(8, 110), postOffice.approach], 116),
  curve([postOffice.approach, direction(27, 110), direction(41, 124), direction(54, 98), direction(56, 58), direction(54, 30), direction(47, 3), direction(36, -12), direction(28, -21), cottage.approach], 99),
];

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
