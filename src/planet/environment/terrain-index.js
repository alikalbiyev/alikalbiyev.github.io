import { MathUtils, Vector3 } from 'three';

const gridSize = 16;
const terrainIndices = new WeakMap();
const empty = [];

function cell(coordinate) {
  return MathUtils.clamp(Math.floor((coordinate + 1) * gridSize / 2), 0, gridSize - 1);
}

function address(x, y, z) {
  return (x * gridSize + y) * gridSize + z;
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
      for (let z = minZ; z <= maxZ; z++) visit(address(x, y, z));
    }
  }
}

export function getTerrainIndex(geometry) {
  const cached = terrainIndices.get(geometry);
  if (cached) return cached;

  const positions = geometry.getAttribute('position');
  const points = Array.from({ length: positions.count }, (_, index) => new Vector3().fromBufferAttribute(positions, index));
  const directions = points.map(point => point.clone().normalize());
  const grid = [];
  const indices = geometry.getIndex().array;

  for (let index = 0; index < indices.length; index += 3) {
    const ia = indices[index];
    const ib = indices[index + 1];
    const ic = indices[index + 2];
    const face = { a: points[ia], b: points[ib], c: points[ic], index: index / 3 };
    visitCells(directions[ia], directions[ib], directions[ic], cell => (grid[cell] ??= []).push(face));
  }

  const index = {
    facesAt(direction) {
      return grid[address(cell(direction.x), cell(direction.y), cell(direction.z))] ?? empty;
    },
    visitFaceCells(a, b, c, visit) {
      visitCells(a, b, c, cell => {
        if (grid[cell]) visit(grid[cell]);
      });
    },
  };
  terrainIndices.set(geometry, index);
  return index;
}
