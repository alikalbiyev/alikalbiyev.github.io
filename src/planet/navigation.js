import { Quaternion, Vector3 } from 'three';
import { characterClearance } from './character.js';
import { isBridgeLane, pond, river } from './landscape.js';
import { planetRadius } from './terrain.js';

export function createNavigation(geometry, blockers) {
  const margin = characterClearance / planetRadius;
  const solid = blockers.map(block => ({
    ...block, edge: Math.cos(block.radius + (block.right ? Math.SQRT2 : 1) * margin),
  }));
  const wet = [{ up: pond.up, width: pond.radius }, ...river]
    .map(({ up, width }) => ({ up, edge: Math.cos(width + margin) }));
  const sample = new Vector3();
  const axis = new Vector3();
  const turn = new Quaternion();
  let graph;

  function isWalkable(up) {
    for (const block of solid) {
      const facing = up.dot(block.up);
      if (facing <= block.edge) continue;
      if (!block.right) return false;
      const x = Math.abs(up.dot(block.right)) * planetRadius / facing;
      const z = Math.abs(up.dot(block.forward)) * planetRadius / facing;
      if (x < block.width / 2 + characterClearance && z < block.depth / 2 + characterClearance) return false;
    }
    return !wet.some(point => up.dot(point.up) > point.edge) || isBridgeLane(up);
  }

  function clear(from, to) {
    const angle = from.angleTo(to);
    if (angle < 1e-7) return isWalkable(to);
    turn.setFromUnitVectors(from, to);
    axis.set(turn.x, turn.y, turn.z).normalize();
    const steps = Math.ceil(angle / 0.012);
    for (let step = 0; step <= steps; step++) {
      sample.copy(from).applyAxisAngle(axis, step * angle / steps);
      if (!isWalkable(sample)) return false;
    }
    return true;
  }

  function buildGraph() {
    const coordinates = geometry.getAttribute('position');
    const vertices = Array.from({ length: coordinates.count }, (_, index) => new Vector3()
      .fromBufferAttribute(coordinates, index).normalize());
    const active = vertices.map(isWalkable);
    const neighbors = vertices.map(() => new Set());
    const faces = geometry.index.array;

    for (let index = 0; index < faces.length; index += 3) {
      for (let side = 0; side < 3; side++) {
        const a = faces[index + side];
        const b = faces[index + ((side + 1) % 3)];
        if (active[a] && active[b]) {
          neighbors[a].add(b);
          neighbors[b].add(a);
        }
      }
    }
    return { vertices, neighbors };
  }

  function nearest(up) {
    let best = -1;
    let alignment = Math.cos(0.16);
    for (const [index, vertex] of graph.vertices.entries()) {
      const dot = vertex.dot(up);
      if (dot > alignment && graph.neighbors[index].size && clear(up, vertex)) {
        alignment = dot;
        best = index;
      }
    }
    return best;
  }

  function search(start, end) {
    const { vertices, neighbors } = graph;
    const open = new Set([start]);
    const previous = new Int32Array(vertices.length).fill(-1);
    const cost = new Float64Array(vertices.length).fill(Infinity);
    const priority = new Float64Array(vertices.length).fill(Infinity);
    cost[start] = 0;
    priority[start] = vertices[start].distanceTo(vertices[end]);

    while (open.size) {
      let current = -1;
      for (const index of open) {
        if (current === -1 || priority[index] < priority[current]) current = index;
      }
      if (current === end) {
        const route = [];
        for (let index = end; index !== -1; index = previous[index]) route.push(vertices[index]);
        return route.reverse();
      }
      open.delete(current);

      for (const next of neighbors[current]) {
        const candidate = cost[current] + vertices[current].distanceTo(vertices[next]);
        if (candidate >= cost[next] || !clear(vertices[current], vertices[next])) continue;
        previous[next] = current;
        cost[next] = candidate;
        priority[next] = candidate + vertices[next].distanceTo(vertices[end]);
        open.add(next);
      }
    }
    return [];
  }

  function findPath(from, to) {
    if (!isWalkable(to)) return [];
    if (clear(from, to)) return [to.clone()];

    graph ??= buildGraph();
    const start = nearest(from);
    const end = nearest(to);
    if (start < 0 || end < 0) return [];
    const route = search(start, end);
    if (!route.length) return [];
    route.push(to.clone());

    const waypoints = [];
    let anchor = from;
    for (let first = 0; first < route.length;) {
      let last = route.length - 1;
      while (last > first && !clear(anchor, route[last])) last--;
      anchor = route[last];
      waypoints.push(anchor);
      first = last + 1;
    }
    return waypoints;
  }

  return { isWalkable, findPath };
}
