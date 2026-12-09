import {
  Color, Float32BufferAttribute, IcosahedronGeometry, MathUtils, Mesh, MeshLambertMaterial, Raycaster, Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const baseRadius = 1.56;
const hills = [
  { direction: [-0.64, 0.71, 0.30], width: 0.60, height: 0.27 },
  { direction: [0.23, 0.91, 0.40], width: 0.50, height: 0.23 },
  { direction: [0.87, 0.27, 0.41], width: 0.51, height: 0.25 },
  { direction: [-0.52, -0.23, 0.83], width: 0.53, height: 0.21 },
  { direction: [0.38, -0.56, 0.74], width: 0.48, height: 0.17 },
  { direction: [-0.64, -0.68, -0.35], width: 0.54, height: 0.22 },
  { direction: [0.43, 0.46, -0.77], width: 0.57, height: 0.26 },
].map(({ direction, width, height }) => ({
  axis: new Vector3(...direction).normalize(),
  edge: Math.cos(width),
  height,
}));

// Sample the continuous terrain along a unit direction from the planet's center.
export function terrainRadiusAt(direction) {
  let radius = baseRadius;
  for (const { axis, edge, height } of hills) {
    radius += height * MathUtils.smoothstep(direction.dot(axis), edge, 1);
  }
  return radius;
}

export function createTerrainSampler(planet) {
  const raycaster = new Raycaster();
  const { origin, direction: rayDirection } = raycaster.ray;
  const hits = [];

  return (direction) => {
    const radius = terrainRadiusAt(direction);
    planet.localToWorld(origin.copy(direction).multiplyScalar(radius + 0.25));
    planet.getWorldPosition(rayDirection).sub(origin).normalize();

    hits.length = 0;
    raycaster.intersectObject(planet, false, hits);
    const [surface] = hits;
    return surface ? planet.worldToLocal(surface.point).length() : radius;
  };
}

export function createPlanet() {
  const sphere = new IcosahedronGeometry(1, 9);
  // Weld the shared edges before shaping the terrain so the surface is closed.
  sphere.deleteAttribute('normal');
  sphere.deleteAttribute('uv');
  const geometry = mergeVertices(sphere);
  sphere.dispose();

  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const direction = new Vector3();
  const meadow = new Color('#91b677');
  const moss = new Color('#6d9a76');
  const ridge = new Color('#bcc981');
  const color = new Color();

  for (let index = 0; index < positions.count; index++) {
    direction.fromBufferAttribute(positions, index).normalize();
    const { x, y, z } = direction;
    const radius = terrainRadiusAt(direction);
    const patch = (1 + Math.sin(x * 8 + z * 3) * Math.cos(y * 6 - z * 4)) / 2;
    const elevation = MathUtils.clamp((radius - baseRadius) / 0.32, 0, 1);

    color.copy(meadow).lerp(moss, patch * 0.65).lerp(ridge, elevation * 0.65);
    color.toArray(colors, index * 3);
    positions.setXYZ(index, x * radius, y * radius, z * radius);
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  return new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
}
