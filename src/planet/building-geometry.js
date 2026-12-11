import { Box3, BufferGeometry, DoubleSide, Matrix4, Vector3 } from 'three';

const boxInterior = 0.4999;
const mergedClearance = 0.008;
const deckClearance = 0.04;

export function omitFlatCap(geometry, axis, coordinate) {
  const positions = geometry.getAttribute('position');
  const source = geometry.getIndex()?.array;
  const count = source?.length ?? positions.count;
  const cap = Math.fround(coordinate);
  const indices = [];
  for (let index = 0; index < count; index += 3) {
    const a = source ? source[index] : index;
    const b = source ? source[index + 1] : index + 1;
    const c = source ? source[index + 2] : index + 2;
    if (positions.getComponent(a, axis) === cap && positions.getComponent(b, axis) === cap
      && positions.getComponent(c, axis) === cap) continue;
    indices.push(a, b, c);
  }
  geometry.clearGroups();
  return geometry.setIndex(indices);
}

export function indexSolidBoxes(boxes) {
  const byLandmark = new Map();
  for (const { landmarkId, finish, matrix } of boxes) {
    if (!landmarkId || finish.transparent || finish.alphaTest > 0) continue;
    if (!byLandmark.has(landmarkId)) byLandmark.set(landmarkId, []);
    byLandmark.get(landmarkId).push(matrix.clone().invert());
  }
  return byLandmark;
}

function boxMembership(geometry, instance, boxes, clearance) {
  const positions = geometry.getAttribute('position');
  const masks = [];
  const transform = new Matrix4();
  const bounds = new Box3();
  const point = new Vector3();
  let overlapping = 0;
  for (const inverseBox of boxes) {
    const m = inverseBox.elements;
    const x = boxInterior - clearance * Math.hypot(m[0], m[4], m[8]);
    const y = boxInterior - clearance * Math.hypot(m[1], m[5], m[9]);
    const z = boxInterior - clearance * Math.hypot(m[2], m[6], m[10]);
    if (Math.min(x, y, z) <= 0) continue;
    transform.multiplyMatrices(inverseBox, instance);
    bounds.copy(geometry.boundingBox).applyMatrix4(transform);
    if (bounds.min.x >= x || bounds.max.x <= -x
      || bounds.min.y >= y || bounds.max.y <= -y
      || bounds.min.z >= z || bounds.max.z <= -z) continue;

    const word = overlapping >>> 5;
    const bit = 1 << (overlapping++ & 31);
    const mask = masks[word] ??= new Int32Array(positions.count);
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(transform);
      if (Math.abs(point.x) < x && Math.abs(point.y) < y && Math.abs(point.z) < z) mask[index] |= bit;
    }
  }
  return masks;
}

export function pruneBuildingGeometry(geometry, instances, solidBoxes) {
  if (instances.some(part => !part.landmarkId)) return geometry;
  const positions = geometry.getAttribute('position');
  const normals = geometry.userData.walkable ? geometry.getAttribute('normal') : null;
  const source = geometry.getIndex()?.array;
  const count = source?.length ?? positions.count;
  const merged = geometry.type === 'BufferGeometry';
  // Pavilion fabric has visible backs and fine gaps around the props. Leave the merged cloth intact.
  const trimBuried = !merged || instances[0].finish.side !== DoubleSide;
  // Leave a wider seam around the deck and trim only the underside within the foundation.
  const clearance = geometry.userData.walkable ? deckClearance : merged ? mergedClearance : 0;
  const buried = new Uint8Array(count / 3).fill(trimBuried ? 1 : 0);
  if (trimBuried) geometry.computeBoundingBox();

  for (const { landmarkId, matrix } of trimBuried ? instances : []) {
    const masks = boxMembership(geometry, matrix, solidBoxes.get(landmarkId) ?? [], clearance);
    let remaining = 0;
    for (let i = 0; i < count; i += 3) {
      const face = i / 3;
      if (!buried[face]) continue;
      const a = source ? source[i] : i;
      const b = source ? source[i + 1] : i + 1;
      const c = source ? source[i + 2] : i + 2;
      // Convexity guarantees that a triangle with all three corners inside one box is buried.
      buried[face] = masks.some(mask => (mask[a] & mask[b] & mask[c]) !== 0);
      remaining += buried[face];
    }
    if (!remaining) break;
  }

  const indices = [];
  const samePoint = (a, b) => positions.getX(a) === positions.getX(b)
    && positions.getY(a) === positions.getY(b) && positions.getZ(a) === positions.getZ(b);
  for (let i = 0; i < count; i += 3) {
    const a = source ? source[i] : i;
    const b = source ? source[i + 1] : i + 1;
    const c = source ? source[i + 2] : i + 2;
    if (buried[i / 3] && (!normals || [a, b, c].every(vertex => normals.getY(vertex) < -0.8))) continue;
    if (!samePoint(a, b) && !samePoint(b, c) && !samePoint(c, a)) indices.push(a, b, c);
  }
  if (indices.length === count) return geometry;

  // Each batch uses one finish. Reuse the original attributes and change only its triangle list.
  const reduced = new BufferGeometry();
  reduced.name = geometry.name;
  reduced.userData = geometry.userData;
  for (const [name, attribute] of Object.entries(geometry.attributes)) reduced.setAttribute(name, attribute);
  reduced.setIndex(indices);
  return reduced;
}
