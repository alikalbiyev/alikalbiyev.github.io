import {
  CanvasTexture, ExtrudeGeometry, Group, Matrix4, Mesh, MeshLambertMaterial,
  PlaneGeometry, Shape, SRGBColorSpace, Vector3,
} from 'three';
import { landmarks, signpostUp, villageRotation } from './landscape.js';
import { brushTexture } from './pigment.js';

const boardColors = ['#e2b781', '#d6a474', '#e9c292', '#dbad77'];
const boardHeights = [0.75, 0.875, 0.325, 0.55];
const boardOffsets = [0.05, 0, 0.05, 0];
const boardScale = 0.67;
const outline = new Shape();
outline.moveTo(-0.185, -0.087);
outline.lineTo(0.47, -0.087);
outline.lineTo(0.47, -0.135);
outline.lineTo(0.66, 0.002);
outline.lineTo(0.47, 0.137);
outline.lineTo(0.47, 0.087);
outline.lineTo(-0.177, 0.082);
outline.lineTo(-0.192, -0.04);
outline.closePath();

function lettering(title) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ink = canvas.getContext('2d');
  ink.font = 'bold 43px Georgia, serif';
  ink.textBaseline = 'middle';
  ink.textAlign = 'center';
  ink.fillStyle = '#402b21';
  ink.fillText(title, 128, 33, 242);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new MeshLambertMaterial({ map, transparent: true, alphaTest: 0.35, depthWrite: false });
}

export function createSignpost(batch, radiusAt) {
  const group = new Group();
  group.name = 'Wooden village directions';
  const up = signpostUp;
  const fromCamera = villageRotation.clone().invert();
  const toCamera = new Vector3(0, 0, 1).applyQuaternion(fromCamera);
  const cameraRight = new Vector3(1, 0, 0).applyQuaternion(fromCamera);
  const forward = toCamera.clone().projectOnPlane(up).normalize();
  const right = new Vector3().crossVectors(up, forward);
  const ground = up.clone().multiplyScalar(radiusAt(up));
  const stamp = batch.at(up, right, forward, ground);
  stamp('box', '#936744', [0, 0.44, 0], [0.054, 0.92, 0.055], [0, 0.12, 0]);
  stamp('box', '#b4895c', [0, 0.89, 0], [0.079, 0.032, 0.078], [0, 0.12, 0]);
  stamp('stone', '#978a72', [0, 0.019, 0], [0.14, 0.062, 0.125]);

  const plank = new ExtrudeGeometry(outline, { depth: 0.036, bevelEnabled: false }).translate(0, 0, -0.018);
  const typeArea = new PlaneGeometry(0.637, 0.159);
  const projected = new Vector3();
  for (const [index, landmark] of landmarks.entries()) {
    // Keep the tip on the trail bearing and tilt the board around that bearing toward the overlook.
    const bearing = landmark.trailhead.clone().projectOnPlane(up).normalize();
    const normal = toCamera.clone().projectOnPlane(bearing).normalize();
    const vertical = new Vector3().crossVectors(normal, bearing);
    const board = new Mesh(plank, new MeshLambertMaterial({ color: boardColors[index], map: brushTexture() }));
    board.name = landmark.label;
    board.position.copy(ground).addScaledVector(up, boardHeights[index])
      .addScaledVector(normal, 0.06).addScaledVector(bearing, boardOffsets[index]);
    projected.copy(bearing).projectOnPlane(toCamera);
    board.scale.setScalar(boardScale);
    board.scale.x *= Math.min(1.50, 1 / projected.length());
    board.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(bearing, vertical, normal));
    const bracket = normal.clone().multiplyScalar(0.03);
    stamp('box', '#a47753', [bracket.dot(right), boardHeights[index] + bracket.dot(up), bracket.dot(forward)],
      [0.058, 0.046, 0.058]);
    const ink = lettering(landmark.label);
    for (const side of [-1, 1]) {
      const letterFace = new Mesh(typeArea, ink);
      letterFace.position.set(0.144, 0, side * 0.019);
      letterFace.rotation.y = side === 1 ? 0 : Math.PI;
      letterFace.rotation.z = bearing.dot(cameraRight) * side > 0 ? 0 : Math.PI;
      board.add(letterFace);
    }
    group.add(board);
  }
  return group;
}
