import { Group, Vector3 } from 'three';
import { buildLandmark } from '../buildings/buildings.js';
import { landmarkEnvelopes } from '../buildings/envelopes.js';
import { pavilionBlockers } from '../buildings/pavilion-site.js';
import { postboxBlockers } from '../buildings/postbox-site.js';
import { workshopBlockers } from '../buildings/workshop-site.js';
import { createPaperBatch } from '../rendering/paper.js';
import {
  bridgeDeckHeight, bridges, direction, isNearPath, isWater, landmarks, offsetDirection,
  paths, plaza, pond, river, tangentFrame, villageLoop, villageSpokes,
} from './landscape.js';
import { createSignpost } from './signpost.js';
import { createSheets } from './surfaces.js';
import { planetRadius, terrainRadiusAt } from './terrain.js';

const groves = [
  [17, -56, 6], [-13, -34, 7], [42, 27, 4], [14, 76, 6], [-38, 46, 7],
  [-20, -78, 6], [-52, -97, 5], [-10, -150, 7], [32, -135, 7],
  [47, -70, 5], [39, 105, 6], [-18, 119, 7], [-35, 158, 6],
];
const grassColors = ['#789852', '#adba70', '#63834a', '#b6c079'];
const leafColors = ['#386c50', '#578450', '#508867', '#789d62', '#346d57'];
const flowerColors = ['#f3e8c8', '#e9c77d', '#d99783', '#dcccd7'];
const villagePaths = new Set(villageSpokes);
const loopPaths = new Set(villageLoop);

function makeRandom() {
  let seed = 38729;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function addWater(sheets) {
  sheets.disk(pond.up, pond.radius * planetRadius, pond.radius * planetRadius, [
    { scale: 0, color: '#478991', lift: 0 },
    { scale: 0.73, color: '#67a8a7', lift: 0 },
    { scale: 0.90, color: '#94bdb1', lift: 0 },
    { scale: 1, color: '#b6b995', lift: 0 },
  ], 42, 0.055);

  sheets.ribbon(river.map(point => point.up), (index) => {
    const width = river[index].width * planetRadius;
    return [
      [-1, '#aeb68e'], [-0.86, '#8cb7aa'], [-0.63, '#68a6a6'],
      [0.12, '#4f929a'], [0.72, '#7ab1ae'], [1, '#b8be99'],
    ].map(([edge, color]) => ({ offset: edge * width, color, lift: 0 }));
  }, point => point.dot(pond.up) > Math.cos(pond.radius * 0.74));

  for (let index = 11; index < river.length - 9; index += 8) {
    const stretch = river.slice(index, index + 3).map(point => point.up);
    if (stretch.some(bridgeDeckHeight)) continue;
    sheets.ribbon(stretch, (row) => [
      { offset: -0.017 - row * 0.002, color: '#9ac7bb', lift: 0 },
      { offset: -0.013 - row * 0.002, color: '#b3d2c8', lift: 0 },
    ]);
  }
}

function addPaths(sheets) {
  // Keep the broad avenues above narrower trails at their shared junctions.
  const connectingPaths = paths.filter(path => !villagePaths.has(path) && !loopPaths.has(path));
  for (const path of [...connectingPaths, ...villageLoop, ...villageSpokes]) {
    const main = villagePaths.has(path);
    const loop = loopPaths.has(path);
    const palette = loop
      ? [[-1, '#93965b'], [-0.76, '#b18c58'], [0.2, '#c6a06b'], [0.82, '#b39461'], [1, '#99945d']]
      : [[-1, '#9c9d63'], [-0.76, '#bd995f'], [0.2, '#d3b17b'], [0.82, '#bb9763'], [1, '#a59f66']];
    sheets.ribbon(path, (index) => {
      const width = (main ? 0.09 : loop ? 0.054 : 0.071)
        + 0.006 * Math.sin(index * 0.64) + 0.004 * Math.cos(index * 1.21);
      return palette.map(([edge, color]) => ({ offset: edge * width, color, lift: 0 }));
    });
  }
}

function addPlaza(sheets, stampAt) {
  sheets.disk(plaza.up, plaza.width, plaza.depth, [
    [0, '#dec096'], [0.25, '#d9bb8c'], [0.5, '#dcbc8c'], [0.73, '#d6b586'],
    [0.85, '#c5a67a'], [0.92, '#c9ad82'], [1, '#ada06d'],
  ].map(([scale, color]) => ({ scale, color, lift: 0 })), 44, 0.075);

  // A few embedded stones mark the edge of the clearing between the paths.
  for (const angle of [5, 20, 153, 166, 181, 265]) {
    const edge = tangentFrame(plaza.up, angle).forward;
    const up = offsetDirection(plaza.up, edge, angle === 265 ? 0.41 : 0.345);
    if (isNearPath(up, 0.052)) continue;
    stampAt(up, angle)('stone', angle % 2 ? '#b4a18a' : '#c0af91', [0, 0.019, 0], [0.096, 0.043, 0.062]);
  }
}

function addBridge(batch, bridge, radiusAt) {
  const { up, across, along, halfLength, halfWidth } = bridge;
  for (let index = 0; index < 12; index++) {
    const x = (index + 0.5) / 12 * halfLength * 2 - halfLength;
    const plankUp = offsetDirection(up, across, x);
    const right = across.clone().projectOnPlane(plankUp).normalize();
    const forward = new Vector3().crossVectors(right, plankUp);
    const center = plankUp.clone().multiplyScalar(radiusAt(plankUp) + bridgeDeckHeight(plankUp));
    const stamp = batch.at(plankUp, right, forward, center);
    stamp('box', index % 3 === 0 ? '#b78a60' : '#cc9f6f', [0, -0.019, 0], [halfLength / 6 + 0.002, 0.036, halfWidth * 2]);

    for (const side of [-1, 1]) {
      const z = side * (halfWidth - 0.009);
      stamp('box', '#986b4b', [0, 0.104, z], [halfLength / 6 + 0.012, 0.027, 0.025]);
      if (index % 3 === 0 || index === 11) {
        stamp('box', '#b4835c', [0, 0.051, z], [0.033, 0.138, 0.035]);
      }
    }
  }
  // Short landing boards join the dirt trail to each end of the deck.
  for (const side of [-1, 1]) {
    const landing = offsetDirection(up, across, side * (halfLength + 0.016));
    batch.at(landing, across.clone().projectOnPlane(landing).normalize(), along, landing.clone().multiplyScalar(radiusAt(landing)))
      ('box', '#b4865d', [0, 0.012, 0], [0.069, 0.025, halfWidth * 2]);
  }
}

export function createEnvironment(terrain) {
  const radiusAt = terrainRadiusAt;
  const batch = createPaperBatch();
  const water = createSheets(() => 1);
  const roads = createSheets(() => 1);
  const shadows = createSheets(radiusAt, true);
  const random = makeRandom();
  const pick = (colors) => colors[Math.floor(random() * colors.length)];
  const blockers = [];
  const groundCover = [];
  const space = (up, radius) => blockers.every(block => up.dot(block.up) < Math.cos(radius + block.radius));
  const plazaClear = (up, margin) => up.dot(plaza.up) < Math.cos((plaza.width + margin) / planetRadius);
  const stampAt = (up, heading) => {
    const { right, forward } = tangentFrame(up, heading);
    return batch.at(up, right, forward, up.clone().multiplyScalar(radiusAt(up)));
  };
  const shadowAt = (up, width, depth) => {
    const downSun = new Vector3(0.71, -0.61, -0.34).projectOnPlane(up).normalize();
    const center = offsetDirection(up, downSun, width * 0.37);
    shadows.disk(center, width * 1.12, depth * 1.09, [
      { scale: 0, color: '#41482e', lift: 0.016, alpha: 0.35 },
      { scale: 0.42, color: '#41482e', lift: 0.016, alpha: 0.24 },
      { scale: 0.74, color: '#41482e', lift: 0.016, alpha: 0.10 },
      { scale: 1, color: '#41482e', lift: 0.016, alpha: 0 },
    ], 14);
  };

  addPlaza(roads, stampAt);
  addPaths(roads);
  addWater(water);
  const signpost = createSignpost(batch, radiusAt);
  for (const bridge of bridges) addBridge(batch, bridge, radiusAt);
  for (const landmark of landmarks) {
    buildLandmark(batch, landmark, radiusAt(landmark.up));
    blockers.push({ ...landmark, radius: Math.hypot(landmark.width, landmark.depth) / (2 * planetRadius), kind: landmark.id });
    const size = landmark.design === 'library' ? landmarkEnvelopes.library : landmark;
    if (landmark.design === 'workshop') shadowAt(landmark.up, 0.82, 0.79);
    else if (landmark.design === 'pavilion') shadowAt(landmark.up, 0.91, 0.91);
    else if (landmark.design === 'postbox') shadowAt(landmark.up, 0.33, 0.36);
    else shadowAt(landmark.up, size.width * 0.8, size.depth * 0.93);
  }

  for (const [latitude, longitude, count] of groves) {
    const center = direction(latitude, longitude);
    let planted = 0;
    for (let attempt = 0; attempt < count * 10 && planted < count; attempt++) {
      const scatter = tangentFrame(center, random() * 360).forward;
      const up = offsetDirection(center, scatter, (0.20 + 0.52 * Math.sqrt(random())));
      const bridgeNearby = bridges.some(bridge => up.dot(bridge.up) > Math.cos(0.27));
      const pondNearby = up.dot(pond.up) > Math.cos(0.23);
      if (bridgeNearby || pondNearby || !plazaClear(up, 0.36) || !space(up, 0.15)
        || isWater(up, 0.054) || isNearPath(up, 0.14)) continue;
      const scale = 0.68 + random() * 0.62;
      const stamp = stampAt(up, random() * 360);
      const lean = (scale - 0.96) * 0.36;
      stamp('box', '#87654b', [0, 0.102 * scale, 0], [0.060 * scale, 0.225 * scale, 0.060 * scale]);
      stamp('cone', pick(leafColors), [0, 0.254 * scale, 0], [0.338 * scale, 0.275 * scale, 0.301 * scale], [lean, 0.41, -0.10]);
      stamp('cone', pick(leafColors), [(0.009 + lean * 0.09) * scale, 0.368 * scale, 0.006], [0.260 * scale, 0.282 * scale, 0.238 * scale], [0.07, 0.97, 0.08 + lean]);
      if (scale > 1.05) stamp('cone', '#80a16a', [0.011, 0.455 * scale, 0], [0.178 * scale, 0.236 * scale, 0.18 * scale], [0, 1.4, -0.08]);
      blockers.push({ up, radius: 0.158 * scale / planetRadius, kind: 'tree', decorative: true });
      shadowAt(up, 0.23 * scale, 0.154 * scale);
      planted++;
    }
  }

  for (let i = 0; i < 370; i++) {
    const y = 2 * random() - 1;
    const theta = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    const up = new Vector3(Math.cos(theta) * ring, y, Math.sin(theta) * ring);
    if (!plazaClear(up, 0.06) || !space(up, 0.052) || isWater(up, 0.013) || isNearPath(up, 0.038)) continue;
    const stamp = stampAt(up, random() * 360);
    const kind = random();
    // Keep these out of the placement checks so collision settings cannot change the scenery.
    const footprint = kind < 0.10 ? 0.081 : kind < 0.22 ? 0.107 : 0.05;
    groundCover.push({ up, radius: footprint / planetRadius, decorative: true });
    if (kind < 0.10) {
      stamp('stone', '#939a8a', [0, 0.027, 0], [0.12, 0.095, 0.086], [0.20, 1.4, 0.21]);
      stamp('stone', '#b6ae9b', [0.067, 0.014, 0.022], [0.058, 0.055, 0.059], [0, 0.5, 0.31]);
    } else if (kind < 0.22) {
      stamp('stone', '#5e8752', [-0.026, 0.045, 0], [0.165, 0.133, 0.1]);
      stamp('stone', '#7a9e61', [0.04, 0.045, 0.023], [0.126, 0.14, 0.12], [0, 0.42, 0]);
    } else {
      for (const side of [-1, 0, 1]) {
        const height = 0.04 + random() * 0.066;
        stamp('wedge', pick(grassColors), [side * 0.034, 0, 0.009 * side], [0.025, height, 0.009], [0, 0.43 * side, -side * 0.26]);
        if (kind > 0.73) {
          stamp('box', '#708e5b', [side * 0.031, height * 0.56, -0.029], [0.011, height * 1.1, 0.012]);
          stamp('stone', pick(flowerColors), [side * 0.031, height * 1.17, -0.029], [0.035, 0.027, 0.035]);
        }
      }
    }
  }

  const group = new Group();
  group.name = 'Miniature papercraft landscape';
  const props = batch.build();
  const roadMesh = roads.build(terrain);
  roadMesh.name = 'Roads and plaza';
  const waterMesh = water.build(terrain);
  waterMesh.name = 'River and pond';
  // Water covers any shared footprint with road paint. Bridge decks still write depth first.
  waterMesh.renderOrder = roadMesh.renderOrder + 1;
  group.add(waterMesh, roadMesh, props.group, shadows.build(), signpost);
  // Keep the planting seed and spacing from the existing scene.
  const collision = blockers.flatMap(block => {
    if (block.design === 'workshop') return workshopBlockers(block);
    if (block.design === 'pavilion') return pavilionBlockers();
    if (block.design === 'postbox') return postboxBlockers();
    if (block.design !== 'library') return block;
    const { width, depth } = landmarkEnvelopes.library;
    return { ...block, width, depth, radius: Math.hypot(width, depth) / (2 * planetRadius) };
  });
  return {
    group, signpost, blockers: [...collision, ...groundCover],
    props: [...props.group.children, ...signpost.children], buildingParts: props.landmarks,
    walkSurfaces: props.group.children.filter(mesh => mesh.geometry.userData.walkable),
  };
}
