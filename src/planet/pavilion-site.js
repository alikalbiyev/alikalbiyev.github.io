import { landmarks, offsetDirection } from './landscape.js';
import { planetRadius, terrainRadiusAt } from './terrain.js';

export const pavilionSite = landmarks.find(landmark => landmark.design === 'pavilion');
export const pavilionEnvelope = {
  width: 1.58, depth: 1.58, height: 1.13,
  entrance: { halfWidth: 0.25, near: 0.61, far: 0.98, depth: 0.49, height: 0.22 },
};
export const pavilionApproach = offsetDirection(pavilionSite.up, pavilionSite.forward, 0.78);
export const pavilionStakes = [-2.17, -1.00, 1.00, 2.17].map(angle => ({ angle, radius: 0.77 }));

const { up, right, forward } = pavilionSite;
const base = terrainRadiusAt(up);

export function pavilionGround(x, z) {
  // Sample at the same tangent coordinates as the fabric hem and the stake feet.
  const point = up.clone().multiplyScalar(base).addScaledVector(right, x).addScaledVector(forward, z);
  let level = base;
  for (let step = 0; step < 4; step++) {
    point.addScaledVector(up, level - point.dot(up));
    const direction = point.clone().normalize();
    level = terrainRadiusAt(direction) * direction.dot(up);
  }
  return level - base;
}

export function pavilionBlockers() {
  const body = { up, radius: Math.atan2(0.56, planetRadius), kind: pavilionSite.id };
  const obstacles = pavilionStakes.map(({ angle, radius }) => ({
    x: Math.sin(angle) * 0.655, z: Math.cos(angle) * 0.655, heading: angle,
    width: 0.032, depth: radius - 0.51 + 0.036,
  }));
  obstacles.push({ x: 0.44, z: 0.60, heading: 0, width: 0.29, depth: 0.24 });
  return [body, ...obstacles.map(({ x, z, heading, width, depth }) => {
    const center = up.clone().multiplyScalar(planetRadius).addScaledVector(right, x).addScaledVector(forward, z).normalize();
    const east = right.clone().applyAxisAngle(up, heading).projectOnPlane(center).normalize();
    return {
      up: center, right: east, forward: east.clone().cross(center), width, depth,
      radius: Math.hypot(width, depth) / (2 * planetRadius), kind: pavilionSite.id,
    };
  })];
}
