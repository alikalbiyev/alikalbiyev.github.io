import { MathUtils } from 'three';
import { landmarks } from './landscape.js';
import { planetRadius, terrainRadiusAt } from './terrain.js';

export const workshopSite = landmarks.find(landmark => landmark.design === 'workshop');
export const workshopEnvelope = {
  width: 1.54, depth: 1.49, height: 1.40,
  entrance: { halfWidth: 0.31, near: 0.42, far: 0.88, depth: 0.351, height: 0.27 },
};

// The three runs make a wraparound dock, a loading step and a projecting front landing.
export const dockRuns = [
  { left: -0.575, right: 0.587, back: -0.466, front: 0.486, across: false },
  { left: -0.736, right: -0.575, back: -0.382, front: 0.382, across: true },
  { left: -0.085, right: 0.509, back: 0.486, front: 0.743, across: true },
];
const dockEdge = [
  [-0.575, -0.466], [0.587, -0.466], [0.587, 0.486], [0.509, 0.486], [0.509, 0.743], [-0.085, 0.743],
  [-0.085, 0.486], [-0.575, 0.486], [-0.575, 0.382], [-0.736, 0.382], [-0.736, -0.382], [-0.575, -0.382],
];
const base = terrainRadiusAt(workshopSite.up);
const basePoint = workshopSite.up.clone().multiplyScalar(base);
const rise = 0.052;

function dockBlend(x, z) {
  const inside = dockRuns.some(run => x >= run.left && x <= run.right && z >= run.back && z <= run.front);
  if (!inside) return 0;
  let clearance = Infinity;
  for (const [i, [x0, z0]] of dockEdge.entries()) {
    const [x1, z1] = dockEdge[(i + 1) % dockEdge.length];
    const dx = x - MathUtils.clamp(x, Math.min(x0, x1), Math.max(x0, x1));
    const dz = z - MathUtils.clamp(z, Math.min(z0, z1), Math.max(z0, z1));
    clearance = Math.min(clearance, dx * dx + dz * dz);
  }
  return MathUtils.smoothstep(Math.sqrt(clearance), 0, 0.125);
}

export function workshopDeckHeight(up, ground) {
  const facing = up.dot(workshopSite.up);
  if (facing < 0.90) return 0;
  const scale = planetRadius / facing;
  const blend = dockBlend(up.dot(workshopSite.right) * scale, up.dot(workshopSite.forward) * scale);
  return blend * Math.max(0, (base + rise) / facing - ground);
}

export function dockPoint(x, z, lift, target) {
  const { up, forward, right } = workshopSite;
  target.copy(up).multiplyScalar(planetRadius).addScaledVector(right, x).addScaledVector(forward, z).normalize();
  const ground = terrainRadiusAt(target);
  return target.multiplyScalar(ground + workshopDeckHeight(target, ground) + lift).sub(basePoint);
}

export function workshopBlockers(landmark) {
  const { up, right, forward } = landmark;
  return [
    [0, 0, 1.015, 0.755],
    [-0.510, -0.06, 0.245, 0.344],
    [-0.543, 0.343, 0.278, 0.198],
    [0.327, 0.586, 0.173, 0.158],
  ].map(([x, z, width, depth]) => {
    const center = up.clone().addScaledVector(right, x / planetRadius).addScaledVector(forward, z / planetRadius).normalize();
    const east = right.clone().projectOnPlane(center).normalize();
    return {
      ...landmark, up: center, right: east, forward: east.clone().cross(center), width, depth,
      radius: Math.hypot(width, depth) / (2 * planetRadius),
    };
  });
}
