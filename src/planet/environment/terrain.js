import {
  Color, DataTexture, Float32BufferAttribute, IcosahedronGeometry, LinearFilter, MathUtils, Mesh,
  MeshLambertMaterial, Raycaster, Vector3,
} from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { brushTexture, paintWash } from '../rendering/pigment.js';
import { getTerrainIndex } from './terrain-index.js';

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
  const terrainIndex = getTerrainIndex(planet.geometry);
  const raycaster = new Raycaster();
  const ray = raycaster.ray;
  const intersection = new Vector3();
  const closest = new Vector3();
  const hits = [];
  const localTerrain = new Mesh(planet.geometry, planet.material);

  return (direction) => {
    // The terrain and foot targets share planet space. Rotation cannot change their height.
    ray.origin.copy(direction).multiplyScalar(planetRadius + 0.3);
    ray.direction.copy(direction).negate().normalize();

    let closestDistance = Infinity;
    for (const { a, b, c } of terrainIndex.facesAt(direction)) {
      if (!ray.intersectTriangle(a, b, c, true, intersection)) continue;
      const distance = ray.origin.distanceToSquared(intersection);
      if (distance < closestDistance) {
        closestDistance = distance;
        closest.copy(intersection);
      }
    }
    if (closestDistance < Infinity) return closest.length();

    // Retain the full-mesh query when the indexed cell produces no intersection.
    hits.length = 0;
    raycaster.intersectObject(localTerrain, false, hits);
    const [surface] = hits;
    return surface ? surface.point.length() : terrainRadiusAt(direction);
  };
}

function soilCoverage(level, ramp) {
  return MathUtils.smoothstep(level, 0.04, 0.11)
    * (1 - MathUtils.smoothstep(level, 0.89, 0.96)) * (1 - ramp * 0.98);
}

function createTerrainPalette() {
  const width = 96;
  const height = 16;
  const pixels = new Uint8Array(width * height * 4);
  const soil = new Color('#9f6747');
  const cardboard = new Color('#d7ae77');
  const edgeColor = new Color();

  for (let row = 0; row < height; row++) {
    const ramp = row / (height - 1);
    for (let column = 0; column < width; column++) {
      const level = column / (width - 1);
      const lowerBand = 1 - MathUtils.smoothstep(Math.abs(level - 0.28), 0.025, 0.08);
      const upperBand = 1 - MathUtils.smoothstep(Math.abs(level - 0.68), 0.035, 0.09);
      edgeColor.copy(soil).lerp(cardboard, 0.15 + lowerBand * 0.45 + upperBand * 0.56);
      const offset = (row * width + column) * 4;
      pixels[offset] = Math.round(edgeColor.r * 255);
      pixels[offset + 1] = Math.round(edgeColor.g * 255);
      pixels[offset + 2] = Math.round(edgeColor.b * 255);
      pixels[offset + 3] = Math.round(soilCoverage(level, ramp) * 255);
    }
  }

  const texture = new DataTexture(pixels, width, height);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createPlanet(pond) {
  const sphere = new IcosahedronGeometry(1, 25);
  // Weld the shared edges before shaping the terrain so the surface is closed.
  sphere.deleteAttribute('normal');
  sphere.deleteAttribute('uv');
  const geometry = mergeVertices(sphere);
  sphere.dispose();

  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const coordinates = new Float32Array(positions.count * 2);
  const brushCoordinates = new Float32Array(positions.count * 2);
  const direction = new Vector3();
  const sample = {};
  const shade = new Color('#5d8b4c');
  const meadow = new Color('#8cae57');
  const sunlit = new Color('#b4c471');
  const coolGrass = new Color('#5e9868');
  const tint = new Color();
  // Keep the basin inside the painted shoreline and taper it into the existing bank.
  const pondRim = Math.cos(pond.radius * 0.50);
  const pondFloor = Math.cos(pond.radius * 0.16);

  for (let index = 0; index < positions.count; index++) {
    direction.fromBufferAttribute(positions, index).normalize();
    const { x, y, z } = direction;
    const { height, level, ramp } = sampleTerrain(direction, sample);
    const depth = 0.014 * MathUtils.smoothstep(direction.dot(pond.up), pondRim, pondFloor);
    const radius = planetRadius + height - depth;
    // Paint large, seamless washes in sphere space, then give them a finer brush direction.
    const field = paintWash(x * 3.8 + 0.34 * Math.sin(y * 5), y * 3.2 + 3.8, z * 3.6 + 1.5);
    const wash = paintWash(x * 7 + z * 3 + 4, y * 8 - x * 2, z * 7 + 5);
    const underpaint = paintWash(x * 4.1 + 9, y * 4.2, z * 4.1 - 5);
    const light = MathUtils.smoothstep(field * 0.76 + wash * 0.24, 0.21, 0.80);
    tint.copy(shade).lerp(meadow, MathUtils.smoothstep(light, 0, 0.66))
      .lerp(sunlit, MathUtils.smoothstep(light, 0.62, 1) * 0.77 + level * 0.075)
      .lerp(coolGrass, MathUtils.smoothstep(underpaint, 0.48, 0.80) * 0.36 * (1 - light * 0.5));
    tint.toArray(colors, index * 3);
    coordinates[index * 2] = level;
    coordinates[index * 2 + 1] = ramp;
    brushCoordinates[index * 2] = x * 3.05 + z * 1.64;
    brushCoordinates[index * 2 + 1] = y * 3.85 + z * 1.83 - x * 0.48;
    positions.setXYZ(index, x * radius, y * radius, z * radius);
  }

  geometry.setAttribute('uv', new Float32BufferAttribute(coordinates, 2));
  geometry.setAttribute('uv1', new Float32BufferAttribute(brushCoordinates, 2));
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();

  const brush = brushTexture().clone();
  brush.channel = 1;
  brush.needsUpdate = true;
  const material = new MeshLambertMaterial({
    map: createTerrainPalette(), aoMap: brush, aoMapIntensity: 0.88, vertexColors: true, flatShading: true,
  });
  material.onBeforeCompile = (shader) => {
    // Blend soil over the interpolated grass wash at the same point as the palette lookup.
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', '')
      .replace('#include <color_fragment>', `
        #include <color_fragment>
        vec4 paintedSoil = texture2D(map, vMapUv);
        diffuseColor.rgb = mix(diffuseColor.rgb, paintedSoil.rgb, paintedSoil.a);
      `);
  };
  return new Mesh(geometry, material);
}
