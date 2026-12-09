import { Group, Vector3 } from 'three';
import { buildLandmark } from './buildings.js';
import {
  bridgeDeckHeight, bridges, direction, isNearPath, isWater, landmarks, offsetDirection, paths, pond, river, tangentFrame,
} from './landscape.js';
import { createPaperBatch } from './paper.js';
import { createSheets } from './surfaces.js';
import { planetRadius, terrainRadiusAt } from './terrain.js';

const groves = [
  [17, -56, 6], [-13, -34, 7], [42, 27, 4], [14, 76, 6], [-38, 46, 7],
  [-20, -78, 6], [-52, -97, 5], [-10, -150, 7], [32, -135, 7],
  [47, -70, 5], [39, 105, 6], [-18, 119, 7], [-35, 158, 6],
];
const grassColors = ['#6e9148', '#a6b45d', '#57793b', '#afbe6c'];
const leafColors = ['#3d6544', '#587f48', '#4c8059', '#729b54', '#306b4e'];
const flowerColors = ['#f4e5b4', '#f0c369', '#dc9580', '#e8d3de'];

function makeRandom() {
  let seed = 38729;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function addWaterAndPaths(sheets) {
  const waterLift = 0.023;
  sheets.disk(pond.up, pond.radius * planetRadius, pond.radius * planetRadius, [
    { scale: 0, color: '#4e939e', lift: waterLift },
    { scale: 0.73, color: '#6faeb1', lift: waterLift },
    { scale: 0.90, color: '#91c5bc', lift: waterLift },
    { scale: 1, color: '#c0c094', lift: waterLift - 0.006 },
  ], 42, 0.055);

  sheets.ribbon(river.map(point => point.up), (index) => {
    const width = river[index].width * planetRadius;
    return [
      [-1, '#b7b381'], [-0.86, '#8abdb3'], [-0.63, '#67a9aa'],
      [0.12, '#508f9d'], [0.72, '#79b6b5'], [1, '#c2c49a'],
    ].map(([edge, color]) => ({ offset: edge * width, color, lift: waterLift }));
  }, point => point.dot(pond.up) > Math.cos(pond.radius * 0.74));

  for (const path of paths) {
    sheets.ribbon(path, (index) => {
      const width = 0.071 + 0.010 * Math.sin(index * 0.64) + 0.004 * Math.cos(index * 1.21);
      return [[-1, '#a59a57'], [-0.76, '#c79b60'], [0.2, '#d1ac71'], [0.82, '#b88e59'], [1, '#a19a59']]
        .map(([edge, color]) => ({ offset: edge * width, color, lift: 0.013 }));
    }, point => isWater(point, 0.006));
  }

  for (let index = 11; index < river.length - 9; index += 8) {
    const stretch = river.slice(index, index + 3).map(point => point.up);
    if (stretch.some(bridgeDeckHeight)) continue;
    sheets.ribbon(stretch, (row) => [
      { offset: -0.017 - row * 0.002, color: '#add6cd', lift: waterLift + 0.005 },
      { offset: -0.013 - row * 0.002, color: '#bfdcd0', lift: waterLift + 0.005 },
    ]);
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
    stamp('box', index % 3 === 0 ? '#b98251' : '#d29d63', [0, -0.019, 0], [halfLength / 6 + 0.002, 0.036, halfWidth * 2]);

    for (const side of [-1, 1]) {
      const z = side * (halfWidth - 0.009);
      stamp('box', '#9a6544', [0, 0.104, z], [halfLength / 6 + 0.012, 0.027, 0.025]);
      if (index % 3 === 0 || index === 11) {
        stamp('box', '#b68254', [0, 0.051, z], [0.033, 0.138, 0.035]);
      }
    }
  }
  // Short landing boards join the dirt trail to each end of the deck.
  for (const side of [-1, 1]) {
    const landing = offsetDirection(up, across, side * (halfLength + 0.016));
    batch.at(landing, across.clone().projectOnPlane(landing).normalize(), along, landing.clone().multiplyScalar(radiusAt(landing)))
      ('box', '#b78051', [0, 0.012, 0], [0.069, 0.025, halfWidth * 2]);
  }
}

export function createEnvironment(spawn) {
  const radiusAt = terrainRadiusAt;
  const batch = createPaperBatch();
  const sheets = createSheets(radiusAt);
  const shadows = createSheets(radiusAt, true);
  const random = makeRandom();
  const pick = (colors) => colors[Math.floor(random() * colors.length)];
  const blockers = [];
  const space = (up, radius) => blockers.every(block => up.dot(block.up) < Math.cos(radius + block.radius));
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

  addWaterAndPaths(sheets);
  for (const bridge of bridges) addBridge(batch, bridge, radiusAt);
  for (const landmark of landmarks) {
    buildLandmark(batch, landmark, radiusAt(landmark.up));
    blockers.push({ ...landmark, radius: Math.hypot(landmark.width, landmark.depth) / (2 * planetRadius), kind: landmark.id });
    shadowAt(landmark.up, landmark.width * 0.8, landmark.depth * 0.93);
  }

  for (const [latitude, longitude, count] of groves) {
    const center = direction(latitude, longitude);
    let planted = 0;
    for (let attempt = 0; attempt < count * 10 && planted < count; attempt++) {
      const scatter = tangentFrame(center, random() * 360).forward;
      const up = offsetDirection(center, scatter, (0.20 + 0.52 * Math.sqrt(random())));
      const bridgeNearby = bridges.some(bridge => up.dot(bridge.up) > Math.cos(0.27));
      const pondNearby = up.dot(pond.up) > Math.cos(0.23);
      if (bridgeNearby || pondNearby || up.dot(spawn) > Math.cos(0.15) || !space(up, 0.09)
        || isWater(up, 0.054) || isNearPath(up, 0.14)) continue;
      const scale = 0.68 + random() * 0.62;
      const stamp = stampAt(up, random() * 360);
      const lean = (scale - 0.96) * 0.36;
      stamp('box', '#815f3d', [0, 0.102 * scale, 0], [0.060 * scale, 0.225 * scale, 0.060 * scale]);
      stamp('cone', pick(leafColors), [0, 0.254 * scale, 0], [0.338 * scale, 0.275 * scale, 0.301 * scale], [lean, 0.41, -0.10]);
      stamp('cone', pick(leafColors), [(0.009 + lean * 0.09) * scale, 0.368 * scale, 0.006], [0.260 * scale, 0.282 * scale, 0.238 * scale], [0.07, 0.97, 0.08 + lean]);
      if (scale > 1.05) stamp('cone', '#779657', [0.011, 0.455 * scale, 0], [0.178 * scale, 0.236 * scale, 0.18 * scale], [0, 1.4, -0.08]);
      blockers.push({ up, radius: 0.158 * scale / planetRadius, kind: 'tree' });
      shadowAt(up, 0.23 * scale, 0.154 * scale);
      planted++;
    }
  }

  for (let i = 0; i < 370; i++) {
    const y = 2 * random() - 1;
    const theta = random() * Math.PI * 2;
    const ring = Math.sqrt(1 - y * y);
    const up = new Vector3(Math.cos(theta) * ring, y, Math.sin(theta) * ring);
    if (!space(up, 0.038) || isWater(up, 0.013) || isNearPath(up, 0.038)) continue;
    const stamp = stampAt(up, random() * 360);
    const kind = random();
    if (kind < 0.10) {
      stamp('stone', '#919183', [0, 0.027, 0], [0.12, 0.095, 0.086], [0.20, 1.4, 0.21]);
      stamp('stone', '#b1aa8d', [0.067, 0.014, 0.022], [0.058, 0.055, 0.059], [0, 0.5, 0.31]);
    } else if (kind < 0.22) {
      stamp('stone', '#608449', [-0.026, 0.045, 0], [0.165, 0.133, 0.1]);
      stamp('stone', '#749a54', [0.04, 0.045, 0.023], [0.126, 0.14, 0.12], [0, 0.42, 0]);
    } else {
      for (const side of [-1, 0, 1]) {
        const height = 0.04 + random() * 0.066;
        stamp('wedge', pick(grassColors), [side * 0.034, 0, 0.009 * side], [0.025, height, 0.009], [0, 0.43 * side, -side * 0.26]);
        if (kind > 0.73) {
          stamp('box', '#6f8c4b', [side * 0.031, height * 0.56, -0.029], [0.011, height * 1.1, 0.012]);
          stamp('stone', pick(flowerColors), [side * 0.031, height * 1.17, -0.029], [0.035, 0.027, 0.035]);
        }
      }
    }
  }

  const group = new Group();
  group.name = 'Miniature papercraft landscape';
  const props = batch.build();
  group.add(sheets.build(), props.group, shadows.build());
  return { group, blockers, props: props.group.children, buildingParts: props.landmarks };
}
