import { Quaternion, Vector3 } from 'three';
import { characterClearance } from '../character/character.js';
import { bridges, isBridgeLane, pond, river } from '../environment/landscape.js';
import { createRouteFrontier } from './route-frontier.js';
import { planetRadius } from '../environment/terrain.js';

function buildingPlanes(block) {
  return [[block.right, block.width], [block.forward, block.depth]].flatMap(([axis, size]) => {
    const plane = block.up.clone().multiplyScalar((size / 2 + characterClearance) / planetRadius);
    return [plane.clone().add(axis), plane.sub(axis)];
  });
}

function crossesBuilding(from, to, planes) {
  // Normalizing a chord does not change the sign of a plane test on the sphere.
  let entry = 0;
  let exit = 1;
  for (const plane of planes) {
    const a = from.dot(plane);
    const b = to.dot(plane);
    if (a < 0 && b < 0) return false;
    if (a < 0) entry = Math.max(entry, a / (a - b));
    else if (b < 0) exit = Math.min(exit, a / (a - b));
    if (entry > exit) return false;
  }
  return true;
}

function capSpan(from, tangent, angle, cap, span) {
  const x = from.dot(cap.up);
  const y = tangent.dot(cap.up);
  const reach = x * x + y * y;
  if (reach <= cap.edgeSquared) return false;
  const center = Math.atan2(y, x);
  const width = Math.acos(cap.edge / Math.sqrt(reach));
  const first = Math.max(0, center - width);
  const last = Math.min(angle, center + width);
  span[0] = first;
  span[1] = last;
  return first < last;
}

export function createNavigation(geometry, blockers, { decorativeCollisions = false } = {}) {
  const margin = characterClearance / planetRadius;
  const solid = blockers.filter(block => decorativeCollisions || !block.decorative).map(block => ({
    ...block, edge: Math.cos(block.radius + (block.right ? Math.SQRT2 : 1) * margin),
  }));
  const wet = [{ up: pond.up, width: pond.radius }, ...river].map(({ up, width }) => {
    const edge = Math.cos(width + margin);
    return { up, edge, edgeSquared: edge ** 2, sine: Math.sin(width + margin) };
  });
  const rectangles = solid.filter(block => block.right).map(buildingPlanes);
  const circles = solid.filter(block => !block.right).map(block => ({ ...block, edgeSquared: block.edge ** 2 }));
  const axis = new Vector3();
  const tangent = new Vector3();
  const midpoint = new Vector3();
  const entry = new Vector3();
  const exit = new Vector3();
  const turn = new Quaternion();
  const span = [0, 0];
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

  function fitsBridge(from, first, last) {
    entry.copy(from).applyAxisAngle(axis, first);
    exit.copy(from).applyAxisAngle(axis, last);
    const within = (normal, limit) => {
      const phase = Math.atan2(tangent.dot(normal), from.dot(normal));
      const peak = (phase >= first && phase <= last) || (phase + Math.PI >= first && phase + Math.PI <= last)
        || (phase - Math.PI >= first && phase - Math.PI <= last);
      if (peak) return Math.hypot(from.dot(normal), tangent.dot(normal)) < limit;
      return Math.max(Math.abs(entry.dot(normal)), Math.abs(exit.dot(normal))) < limit;
    };

    return bridges.some(bridge => entry.dot(bridge.up) > 0.96 && exit.dot(bridge.up) > 0.96
      && within(bridge.across, bridge.laneAcross) && within(bridge.along, bridge.laneAlong));
  }

  function clear(from, to) {
    const angle = from.angleTo(to);
    if (angle < 1e-7) return isWalkable(to);
    turn.setFromUnitVectors(from, to);
    axis.set(turn.x, turn.y, turn.z).normalize();
    if (angle > 2.8) {
      const halfway = from.clone().applyAxisAngle(axis, angle * 0.5);
      return clear(from, halfway) && clear(halfway, to);
    }

    if (rectangles.some(planes => crossesBuilding(from, to, planes))) return false;
    tangent.crossVectors(axis, from).normalize();
    for (const circle of circles) {
      // A saved position inside scenery can step out if decorative collisions are re-enabled.
      if (circle.decorative && from.dot(circle.up) > circle.edge && to.dot(circle.up) <= circle.edge) continue;
      if (capSpan(from, tangent, angle, circle, span)) return false;
    }
    midpoint.copy(from).add(to).normalize();
    const cosine = Math.cos(angle * 0.5);
    const sine = Math.sin(angle * 0.5);
    for (const water of wet) {
      // The whole arc lies within half its angle of its midpoint.
      if (midpoint.dot(water.up) < cosine * water.edge - sine * water.sine - 1e-12) continue;
      if (capSpan(from, tangent, angle, water, span) && !fitsBridge(from, span[0], span[1])) return false;
    }
    return true;
  }

  function buildGraph() {
    const coordinates = geometry.getAttribute('position');
    const vertices = Array.from({ length: coordinates.count }, (_, index) => new Vector3()
      .fromBufferAttribute(coordinates, index).normalize());
    const active = vertices.map(isWalkable);
    const neighbors = vertices.map(() => []);
    const faces = geometry.index.array;

    for (let index = 0; index < faces.length; index += 3) {
      for (let side = 0; side < 3; side++) {
        const a = faces[index + side];
        const b = faces[index + ((side + 1) % 3)];
        if (active[a] && active[b]) {
          if (!neighbors[a].includes(b)) neighbors[a].push(b);
          if (!neighbors[b].includes(a)) neighbors[b].push(a);
        }
      }
    }
    const firstEdge = new Uint32Array(vertices.length + 1);
    for (let index = 0; index < vertices.length; index++) firstEdge[index + 1] = firstEdge[index] + neighbors[index].length;
    const destinations = new Uint32Array(firstEdge[vertices.length]);
    let edge = 0;
    for (const adjacent of neighbors) {
      for (const vertex of adjacent) destinations[edge++] = vertex;
    }
    return { vertices, firstEdge, destinations, passages: new Int8Array(destinations.length) };
  }

  function connections(up) {
    const connected = [];
    const alignment = Math.cos(0.16);
    for (const [index, vertex] of graph.vertices.entries()) {
      const dot = vertex.dot(up);
      if (dot > alignment && graph.firstEdge[index + 1] > graph.firstEdge[index] && clear(up, vertex)) {
        connected.push(index);
      }
    }
    return connected;
  }

  function search(from, to) {
    const { vertices, firstEdge, destinations, passages } = graph;
    const starts = connections(from);
    const goals = new Set(connections(to));
    if (!starts.length || !goals.size) return [];

    const previous = new Int32Array(vertices.length).fill(-1);
    const cost = new Float64Array(vertices.length).fill(Infinity);
    const priority = new Float64Array(vertices.length).fill(Infinity);
    const open = createRouteFrontier(priority);
    for (const start of starts) {
      cost[start] = from.distanceTo(vertices[start]);
      priority[start] = cost[start] + vertices[start].distanceTo(to);
      open.add(start);
    }

    while (open.size) {
      const current = open.take();
      if (goals.has(current)) {
        const route = [];
        for (let index = current; index !== -1; index = previous[index]) route.push(vertices[index]);
        return route.reverse();
      }
      for (let edge = firstEdge[current]; edge !== firstEdge[current + 1]; edge++) {
        const next = destinations[edge];
        const candidate = cost[current] + vertices[current].distanceTo(vertices[next]);
        if (candidate >= cost[next]) continue;
        // A mesh edge and its obstacles are static. Cache each direction independently.
        if (passages[edge] === 0) passages[edge] = clear(vertices[current], vertices[next]) ? 1 : -1;
        if (passages[edge] < 0) continue;
        previous[next] = current;
        cost[next] = candidate;
        priority[next] = candidate + vertices[next].distanceTo(to);
        open.add(next);
      }
    }
    return [];
  }

  function findPath(from, to) {
    if (!isWalkable(to)) return [];
    if (clear(from, to)) return [to.clone()];

    graph ??= buildGraph();
    const route = search(from, to);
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

  return { isWalkable, findPath, clear };
}
