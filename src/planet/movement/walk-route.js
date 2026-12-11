import { MathUtils, Quaternion, Vector3 } from 'three';
import { planetRadius } from '../environment/terrain.js';

export function createWalkRoute(from, waypoints, clear) {
  const turn = new Quaternion();
  const axis = new Vector3();
  const points = [from, ...waypoints].filter((point, index, route) =>
    index === 0 || point.distanceToSquared(route[index - 1]) > 1e-10).map(point => point.clone());

  function along(start, end, distance) {
    turn.setFromUnitVectors(start, end);
    axis.set(turn.x, turn.y, turn.z).normalize();
    return start.clone().applyAxisAngle(axis, distance / planetRadius);
  }

  function roundCorner(previous, corner, next) {
    const reach = Math.min(0.22, previous.angleTo(corner) * planetRadius * 0.44, corner.angleTo(next) * planetRadius * 0.44);
    for (const fraction of [1, 0.65, 0.38, 0.20]) {
      const trim = reach * fraction;
      if (trim < 0.009) break;
      const entry = along(corner, previous, trim);
      const exit = along(corner, next, trim);
      // Both middle controls lie on the shortcut corner, preserving the entry and exit tangents.
      const samples = Array.from({ length: 9 }, (_, index) => {
        const t = index / 8;
        const u = 1 - t;
        return entry.clone().multiplyScalar(u ** 3).addScaledVector(corner, 3 * u * t)
          .addScaledVector(exit, t ** 3).normalize();
      });
      if (samples.every((point, index) => !index || clear(samples[index - 1], point))) return samples;
    }
    return [corner];
  }

  const rounded = [points[0]];
  for (let index = 1; index < points.length - 1; index++) {
    rounded.push(...roundCorner(points[index - 1], points[index], points[index + 1]));
  }
  if (points.length > 1) rounded.push(points.at(-1));

  let length = 0;
  const arcs = [];
  for (let index = 1; index < rounded.length; index++) {
    const start = rounded[index - 1];
    const end = rounded[index];
    const angle = start.angleTo(end);
    if (angle < 1e-7) continue;
    turn.setFromUnitVectors(start, end);
    arcs.push({ start, axis: new Vector3(turn.x, turn.y, turn.z).normalize(), offset: length });
    length += angle * planetRadius;
  }

  const before = new Vector3();
  const after = new Vector3();
  const current = new Vector3();

  function position(distance, target) {
    if (!arcs.length || distance >= length) return target.copy(rounded.at(-1));
    const distanceAlong = MathUtils.clamp(distance, 0, length);
    let lower = 0;
    let upper = arcs.length - 1;
    while (lower < upper) {
      const middle = Math.ceil((lower + upper) / 2);
      if (arcs[middle].offset <= distanceAlong) lower = middle;
      else upper = middle - 1;
    }
    const arc = arcs[lower];
    return target.copy(arc.start).applyAxisAngle(arc.axis, (distanceAlong - arc.offset) / planetRadius);
  }

  function direction(distance, target) {
    position(distance - 0.025, before);
    position(distance + 0.025, after);
    position(distance, current);
    target.subVectors(after, before);
    if (target.lengthSq() < 1e-10) target.subVectors(after, current);
    if (target.lengthSq() < 1e-10) target.subVectors(current, before);
    return target.projectOnPlane(current).normalize();
  }

  return { length, position, direction };
}
