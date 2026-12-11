import { BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { conformToTerrain } from './ground-projection.js';
import { offsetDirection, tangentFrame } from './landscape.js';
import { brushTexture, paintWash } from '../rendering/pigment.js';
import { planetRadius } from './terrain.js';

export function createSheets(radiusAt, transparent = false) {
  const positions = [];
  const colors = [];
  const indices = [];
  const coordinates = [];
  const tint = new Color();

  function patch(rows) {
    const start = positions.length / 3;
    for (const row of rows) {
      for (const { up, lift, color, alpha = 1 } of row) {
        const radius = radiusAt(up) + lift;
        positions.push(up.x * radius, up.y * radius, up.z * radius);
        tint.set(color);
        if (!transparent) {
          tint.multiplyScalar(0.88 + paintWash(up.x * 11 + up.z * 4, up.y * 13, up.z * 9 + 6) * 0.20);
          coordinates.push(up.x * 3.7 + up.z * 1.65, up.y * 4.7 + up.z * 1.90);
        }
        colors.push(tint.r, tint.g, tint.b);
        if (transparent) colors.push(alpha);
      }
    }

    const width = rows[0].length;
    for (let row = 0; row < rows.length - 1; row++) {
      for (let column = 0; column < width - 1; column++) {
        const a = start + row * width + column;
        indices.push(a, a + 1, a + width, a + 1, a + width + 1, a + width);
      }
    }
  }

  function ribbon(points, bands, skip = () => false) {
    let rows = [];
    for (const [index, point] of points.entries()) {
      if (skip(point, index)) {
        if (rows.length > 1) patch(rows);
        rows = [];
        continue;
      }
      const tangent = points[Math.min(index + 1, points.length - 1)].clone()
        .sub(points[Math.max(0, index - 1)]).projectOnPlane(point).normalize();
      const across = new Vector3().crossVectors(point, tangent).normalize();
      rows.push(bands(index).map(({ offset, color, lift }) => ({
        up: offsetDirection(point, across, offset), color, lift,
      })));
    }
    if (rows.length > 1) patch(rows);
  }

  function disk(up, width, depth, bands, detail, uneven = 0) {
    const { right, forward } = tangentFrame(up);
    patch(bands.map(({ scale, color, lift, alpha }) => Array.from({ length: detail + 1 }, (_, index) => {
      const angle = index / detail * Math.PI * 2;
      const ruffle = 1 + uneven * (Math.sin(angle * 3 + 0.7) + Math.cos(angle * 5) * 0.5);
      return {
        up: up.clone().addScaledVector(right, Math.cos(angle) * width * scale * ruffle / planetRadius)
          .addScaledVector(forward, Math.sin(angle) * depth * scale * ruffle / planetRadius).normalize(),
        color, lift, alpha,
      };
    })));
  }

  function build(terrain) {
    let geometry = new BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, transparent ? 4 : 3));
    if (!transparent) geometry.setAttribute('uv', new Float32BufferAttribute(coordinates, 2));
    if (terrain) {
      const footprint = geometry;
      geometry = conformToTerrain(footprint, terrain);
      footprint.dispose();
    }
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, new MeshLambertMaterial({
      vertexColors: true, side: DoubleSide, flatShading: true, transparent, depthWrite: !transparent && !terrain,
      polygonOffset: Boolean(terrain), polygonOffsetFactor: terrain ? -1 : 0, polygonOffsetUnits: terrain ? -8 : 0,
      map: transparent ? null : brushTexture(),
    }));
    // Draw the paint over the ground after opaque scenery has written its depth.
    if (terrain) mesh.renderOrder = 1;
    return mesh;
  }

  return { ribbon, disk, build };
}
