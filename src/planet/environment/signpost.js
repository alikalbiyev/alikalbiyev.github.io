import {
  CanvasTexture, ExtrudeGeometry, Group, Matrix4, Mesh, MeshLambertMaterial,
  PlaneGeometry, Shape, SRGBColorSpace, Vector3,
} from 'three';
import { landmarks, signpostUp, villageSpawn } from './landscape.js';
import { brushTexture } from '../rendering/pigment.js';

const tierByDestination = { 'personal-info': 0, projects: 1, about: 2, contact: 3 };
const lowestTier = 0.22;
const tierSpacing = 0.26;
const boardDepth = 0.024;
const bevel = 0.003;
const faceOffset = boardDepth / 2 + bevel + 0.0006;
const pitch = Math.PI / 18;

const outline = new Shape();
outline.moveTo(0.023, -0.046);
outline.lineTo(0.036, -0.056);
outline.lineTo(0.436, -0.056);
outline.lineTo(0.436, -0.078);
outline.lineTo(0.562, 0);
outline.lineTo(0.436, 0.078);
outline.lineTo(0.436, 0.056);
outline.lineTo(0.036, 0.056);
outline.lineTo(0.023, 0.046);
outline.closePath();

function lettering(title) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ink = canvas.getContext('2d');
  const fontSize = 46;
  const maxWidth = 246;
  ink.font = `bold ${fontSize}px Georgia, serif`;
  const textWidth = ink.measureText(title).width;
  if (textWidth > maxWidth) {
    ink.font = `bold ${Math.floor(fontSize * maxWidth / textWidth)}px Georgia, serif`;
  }
  ink.textBaseline = 'middle';
  ink.textAlign = 'center';
  ink.fillStyle = '#402b21';
  ink.fillText(title, 128, 33, maxWidth);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new MeshLambertMaterial({ map, transparent: true, alphaTest: 0.03, depthWrite: false });
}

export function createSignpost(batch, radiusAt) {
  const group = new Group();
  group.name = 'Wooden village directions';
  const up = signpostUp;
  const plazaSide = villageSpawn.clone().projectOnPlane(up).normalize();
  const right = new Vector3().crossVectors(up, plazaSide);
  const ground = up.clone().multiplyScalar(radiusAt(up));
  const stamp = batch.at(up, right, plazaSide, ground);
  stamp('box', '#936744', [0, 0.505, 0], [0.056, 1.05, 0.056]);
  stamp('box', '#b4895c', [0, 1.036, 0], [0.073, 0.024, 0.073]);
  stamp('stone', '#978a72', [0, 0.019, 0], [0.14, 0.062, 0.125]);

  const plank = new ExtrudeGeometry(outline, {
    depth: boardDepth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
  }).translate(0, 0, -boardDepth / 2);
  const grain = brushTexture();
  const wood = [
    new MeshLambertMaterial({ color: '#deb487', map: grain }),
    new MeshLambertMaterial({ color: '#bc8f64', map: grain }),
  ];
  const typeArea = new PlaneGeometry(0.385, 0.102);
  for (const landmark of landmarks) {
    const height = lowestTier + tierByDestination[landmark.id] * tierSpacing;
    const bearing = landmark.trailhead.clone().projectOnPlane(up).normalize();
    const normal = new Vector3().crossVectors(bearing, up);
    // Give each plank the same pitch, banking the broad face toward the plaza.
    const tilt = normal.dot(plazaSide) >= 0 ? -pitch : pitch;
    const vertical = up.clone().applyAxisAngle(bearing, tilt);
    normal.crossVectors(bearing, vertical);
    const board = new Mesh(plank, wood);
    board.name = landmark.label;
    board.position.copy(ground).addScaledVector(up, height);
    board.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(bearing, vertical, normal));
    stamp('box', '#a47753', [0, height, 0], [0.079, 0.043, 0.079]);

    const ink = lettering(landmark.label);
    for (const side of [-1, 1]) {
      const letterFace = new Mesh(typeArea, ink);
      letterFace.position.set(0.241, 0, side * faceOffset);
      // Turn the back print around the vertical axis so it reads from its own side.
      letterFace.rotation.y = side === 1 ? 0 : Math.PI;
      board.add(letterFace);
    }
    group.add(board);
  }
  return group;
}
