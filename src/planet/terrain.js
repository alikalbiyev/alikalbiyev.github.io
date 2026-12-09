import {
  Color, DataTexture, Float32BufferAttribute, IcosahedronGeometry, LinearFilter, MathUtils, Mesh,
  MeshLambertMaterial, Raycaster, Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export const planetRadius = 2.106;

const outline = [0.94, 0.97, 0.79, 1.01, 0.94, 0.82, 0.97, 0.86].map((edge, index) => {
  const angle = index * Math.PI / 4;
  return { x: Math.cos(angle), y: Math.sin(angle), edge };
});

const terraces = [
  { direction: [-0.40, 0.70, 0.60], width: 0.77, length: 0.54, turn: -0.18, ramp: -0.68, height: 0.145 },
  { direction: [0.58, -0.27, 0.77], width: 0.49, length: 0.43, turn: 0.36, ramp: 2.32, height: 0.117 },
  { direction: [-0.67, -0.61, -0.32], width: 0.63, length: 0.57, turn: -0.36, ramp: 0.82, height: 0.122 },
].map(({ direction, width, length, turn, ramp, height }) => {
  const axis = new Vector3(...direction).normalize();
  const east = new Vector3(0, 1, 0).cross(axis).normalize().applyAxisAngle(axis, turn);
  const north = new Vector3().crossVectors(axis, east);
  return { axis, east, north, width, length, rampX: Math.cos(ramp), rampY: Math.sin(ramp), height };
});

function sampleTerrain(direction, sample) {
  sample.height = 0;
  sample.level = 0;
  sample.ramp = 0;

  for (const terrace of terraces) {
    const facing = direction.dot(terrace.axis);
    if (facing < 0.69) continue;

    // Project onto a tangent plane and use a clipped polygon for the paper-cut outline.
    const x = direction.dot(terrace.east) / (facing * terrace.width);
    const y = direction.dot(terrace.north) / (facing * terrace.length);
    let edgeDistance = -Infinity;
    for (const edge of outline) {
      edgeDistance = Math.max(edgeDistance, x * edge.x + y * edge.y - edge.edge);
    }

    const alignment = (x * terrace.rampX + y * terrace.rampY) / Math.max(0.001, Math.hypot(x, y));
    const ramp = MathUtils.smoothstep(alignment, 0.87, 0.985);
    const level = 1 - MathUtils.smoothstep(edgeDistance, -0.15, 0.07 + ramp * 0.21);
    const height = level * terrace.height;
    if (height > sample.height) {
      sample.height = height;
      sample.level = level;
      sample.ramp = ramp;
    }
  }

  return sample;
}

// Sample the continuous terrain along a unit direction from the planet's center.
export function terrainRadiusAt(direction) {
  return planetRadius + sampleTerrain(direction, {}).height;
}

export function createTerrainSampler(planet) {
  const raycaster = new Raycaster();
  const { origin, direction: rayDirection } = raycaster.ray;
  const hits = [];

  return (direction) => {
    planet.localToWorld(origin.copy(direction).multiplyScalar(planetRadius + 0.3));
    planet.getWorldPosition(rayDirection).sub(origin).normalize();

    hits.length = 0;
    raycaster.intersectObject(planet, false, hits);
    const [surface] = hits;
    return surface ? planet.worldToLocal(surface.point).length() : terrainRadiusAt(direction);
  };
}

function createTerrainPalette() {
  const width = 96;
  const height = 16;
  const pixels = new Uint8Array(width * height * 4);
  const meadow = new Color('#a0b95e');
  const grassTop = new Color('#afc565');
  const soil = new Color('#925a38');
  const cardboard = new Color('#d5a366');
  const edgeColor = new Color();
  const color = new Color();

  for (let row = 0; row < height; row++) {
    const ramp = row / (height - 1);
    for (let column = 0; column < width; column++) {
      const level = column / (width - 1);
      const soilAmount = MathUtils.smoothstep(level, 0.04, 0.11)
        * (1 - MathUtils.smoothstep(level, 0.89, 0.96)) * (1 - ramp * 0.98);
      const lowerBand = 1 - MathUtils.smoothstep(Math.abs(level - 0.28), 0.025, 0.08);
      const upperBand = 1 - MathUtils.smoothstep(Math.abs(level - 0.68), 0.035, 0.09);
      edgeColor.copy(soil).lerp(cardboard, 0.16 + lowerBand * 0.48 + upperBand * 0.64);
      color.copy(meadow).lerp(grassTop, level).lerp(edgeColor, soilAmount);
      const offset = (row * width + column) * 4;
      pixels[offset] = Math.round(color.r * 255);
      pixels[offset + 1] = Math.round(color.g * 255);
      pixels[offset + 2] = Math.round(color.b * 255);
      pixels[offset + 3] = 255;
    }
  }

  const texture = new DataTexture(pixels, width, height);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createPlanet() {
  const sphere = new IcosahedronGeometry(1, 25);
  // Weld the shared edges before shaping the terrain so the surface is closed.
  sphere.deleteAttribute('normal');
  sphere.deleteAttribute('uv');
  const geometry = mergeVertices(sphere);
  sphere.dispose();

  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const coordinates = new Float32Array(positions.count * 2);
  const direction = new Vector3();
  const sample = {};

  for (let index = 0; index < positions.count; index++) {
    direction.fromBufferAttribute(positions, index).normalize();
    const { x, y, z } = direction;
    const { height, level, ramp } = sampleTerrain(direction, sample);
    const radius = planetRadius + height;
    const patch = (1 + Math.sin(x * 5 + z * 2) * Math.cos(y * 5 - z * 2)) / 2;
    colors.fill(1 - patch * 0.29, index * 3, index * 3 + 3);
    coordinates[index * 2] = level;
    coordinates[index * 2 + 1] = ramp;
    positions.setXYZ(index, x * radius, y * radius, z * radius);
  }

  geometry.setAttribute('uv', new Float32BufferAttribute(coordinates, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const material = new MeshLambertMaterial({ map: createTerrainPalette(), vertexColors: true, flatShading: true });
  return new Mesh(geometry, material);
}
