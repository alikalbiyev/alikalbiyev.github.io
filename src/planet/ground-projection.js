import { BufferGeometry, Float32BufferAttribute, MathUtils, Vector3 } from 'three';

const gridSize = 16;

function cell(coordinate) {
  return MathUtils.clamp(Math.floor((coordinate + 1) * gridSize / 2), 0, gridSize - 1);
}

function visitCells(a, b, c, visit) {
  // Normalizing a point inside the triangle can move it beyond the corner bounds.
  const padding = 1 - Math.min(a.dot(b), b.dot(c), c.dot(a)) + 1e-7;
  const minX = cell(Math.min(a.x, b.x, c.x) - padding);
  const maxX = cell(Math.max(a.x, b.x, c.x) + padding);
  const minY = cell(Math.min(a.y, b.y, c.y) - padding);
  const maxY = cell(Math.max(a.y, b.y, c.y) + padding);
  const minZ = cell(Math.min(a.z, b.z, c.z) - padding);
  const maxZ = cell(Math.max(a.z, b.z, c.z) + padding);
  for (let x = minX; x <= maxX; x++) {
    for (let y = minY; y <= maxY; y++) {
      for (let z = minZ; z <= maxZ; z++) visit((x * gridSize + y) * gridSize + z);
    }
  }
}

function indexTerrain(terrain) {
  const positions = terrain.getAttribute('position');
  const points = Array.from({ length: positions.count }, (_, index) => new Vector3().fromBufferAttribute(positions, index));
  const directions = points.map(point => point.clone().normalize());
  const grid = [];
  const indices = terrain.getIndex().array;

  for (let index = 0; index < indices.length; index += 3) {
    const ia = indices[index];
    const ib = indices[index + 1];
    const ic = indices[index + 2];
    const [a, b, c] = [directions[ia], directions[ib], directions[ic]];
    const edges = [new Vector3().crossVectors(a, b), new Vector3().crossVectors(b, c), new Vector3().crossVectors(c, a)];
    if (edges[0].dot(c) < 0) edges.forEach(edge => edge.negate());
    const origin = points[ia];
    const normal = points[ib].clone().sub(origin).cross(points[ic].clone().sub(origin)).normalize();
    const face = { edges, normal, distance: normal.dot(origin), stamp: -1 };
    visitCells(a, b, c, index => (grid[index] ??= []).push(face));
  }
  return grid;
}

function clip(polygon, plane) {
  const clipped = [];
  let previous = polygon[polygon.length - 1];
  let previousDistance = plane.dot(previous.up);
  for (const vertex of polygon) {
    const distance = plane.dot(vertex.up);
    if ((distance >= 0) !== (previousDistance >= 0)) {
      const t = previousDistance / (previousDistance - distance);
      clipped.push({
        up: previous.up.clone().lerp(vertex.up, t),
        color: previous.color.clone().lerp(vertex.color, t),
        u: MathUtils.lerp(previous.u, vertex.u, t),
        v: MathUtils.lerp(previous.v, vertex.v, t),
      });
    }
    if (distance >= 0) clipped.push(vertex);
    previous = vertex;
    previousDistance = distance;
  }
  return clipped;
}

export function conformToTerrain(sheet, terrain) {
  const grid = indexTerrain(terrain);
  const sourcePositions = sheet.getAttribute('position');
  const sourceColors = sheet.getAttribute('color');
  const sourceUVs = sheet.getAttribute('uv');
  const vertices = Array.from({ length: sourcePositions.count }, (_, index) => ({
    up: new Vector3().fromBufferAttribute(sourcePositions, index).normalize(),
    color: new Vector3().fromBufferAttribute(sourceColors, index),
    u: sourceUVs.getX(index),
    v: sourceUVs.getY(index),
  }));
  const indices = sheet.getIndex().array;
  const positions = [];
  const colors = [];
  const uv = [];
  const faces = [];
  const cross = new Vector3();

  for (let index = 0; index < indices.length; index += 3) {
    const triangle = [vertices[indices[index]], vertices[indices[index + 1]], vertices[indices[index + 2]]];
    const [a, b, c] = triangle.map(vertex => vertex.up);
    if (Math.abs(a.dot(cross.crossVectors(b, c))) < 1e-12) continue;

    // Cut the footprint along terrain edges before projecting onto each flat face.
    visitCells(a, b, c, cell => {
      for (const face of grid[cell] ?? []) {
        if (face.stamp === index) continue;
        face.stamp = index;
        let polygon = triangle;
        for (const edge of face.edges) {
          polygon = clip(polygon, edge);
          if (polygon.length < 3) break;
        }
        if (polygon.length < 3) continue;

        const first = positions.length / 3;
        for (const { up, color, u, v } of polygon) {
          const scale = face.distance / face.normal.dot(up);
          positions.push(up.x * scale, up.y * scale, up.z * scale);
          colors.push(color.x, color.y, color.z);
          uv.push(u, v);
        }
        for (let corner = 1; corner < polygon.length - 1; corner++) {
          faces.push(first, first + corner, first + corner + 1);
        }
      }
    });
  }

  const geometry = new BufferGeometry();
  geometry.setIndex(faces);
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geometry;
}
