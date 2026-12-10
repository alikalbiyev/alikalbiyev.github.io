import { landmarks } from './landscape.js';
import { planetRadius, terrainRadiusAt } from './terrain.js';

export const postboxSite = landmarks.find(landmark => landmark.design === 'postbox');
export const postboxEnvelope = { width: 0.57, depth: 0.65, height: 1.13, reachDistance: 0.59, focusHeight: 0.60 };
export const postboxParcels = [
  { x: 0.177, z: 0.116, yaw: -0.24, width: 0.098, depth: 0.076, height: 0.058 },
  { x: -0.192, z: -0.069, yaw: 0.29, width: 0.090, depth: 0.071, height: 0.073 },
];

const { up, right, forward } = postboxSite;
const ground = terrainRadiusAt(up);

export function postboxGround(x, z) {
  const onSurface = up.clone().multiplyScalar(ground).addScaledVector(right, x).addScaledVector(forward, z).normalize();
  return terrainRadiusAt(onSurface) * onSurface.dot(up) - ground;
}

export function postboxBlockers() {
  const post = { up, radius: Math.atan2(0.13, planetRadius), kind: postboxSite.id };
  return [post, ...postboxParcels.map(({ x, z, yaw, width, depth }) => {
    const center = up.clone().multiplyScalar(planetRadius).addScaledVector(right, x).addScaledVector(forward, z).normalize();
    const east = right.clone().applyAxisAngle(up, yaw).projectOnPlane(center).normalize();
    return {
      up: center, right: east, forward: east.clone().cross(center), width, depth,
      radius: Math.hypot(width, depth) / (2 * planetRadius), kind: postboxSite.id,
    };
  })];
}
