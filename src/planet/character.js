import { BoxGeometry, Group, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { villageRotation, villageSpawn } from './landscape.js';
import { createTerrainSampler } from './terrain.js';

export const characterScale = 0.60;
export const soleInset = 0.005 * characterScale;
export const characterClearance = 0.10 * characterScale;
export const legRig = { hip: 0.228, upper: 0.094, lower: 0.091, ankle: 0.046 };

const palette = {
  skin: '#f1bd96',
  hair: '#705046',
  face: '#482f30',
  cheeks: '#dc8c7f',
  sweater: '#d88c79',
  pocket: '#e5aa92',
  trousers: '#8292b1',
  cuffs: '#7385a4',
  boots: '#586982',
  trim: '#fbebcb',
};

const materials = Object.fromEntries(
  Object.entries(palette).map(([name, color]) => [name, new MeshLambertMaterial({ color })]),
);
const cube = new BoxGeometry();

function addBlock(parent, material, size, position) {
  const block = new Mesh(cube, materials[material]);
  block.scale.set(...size);
  block.position.set(...position);
  parent.add(block);
  return block;
}

function addPivot(parent, name, x, y) {
  const pivot = new Group();
  pivot.name = name;
  pivot.position.set(x, y, 0);
  parent.add(pivot);
  return pivot;
}

export function createCharacter() {
  const character = new Group();
  character.name = 'Paper explorer';
  character.scale.setScalar(characterScale);
  const pelvis = addPivot(character, 'pelvis', 0, legRig.hip);

  addBlock(pelvis, 'trousers', [0.191, 0.045, 0.125], [0, 0.005, 0]);
  addBlock(pelvis, 'sweater', [0.217, 0.160, 0.134], [0, 0.085, 0]);
  addBlock(pelvis, 'trim', [0.082, 0.018, 0.009], [0, 0.148, 0.068]);
  addBlock(pelvis, 'pocket', [0.047, 0.036, 0.008], [0.051, 0.078, 0.068]);

  const head = addPivot(pelvis, 'head', 0, 0.242);
  addBlock(head, 'skin', [0.228, 0.184, 0.202], [0, 0, 0]);
  addBlock(head, 'hair', [0.236, 0.046, 0.210], [0, 0.078, -0.001]);
  addBlock(head, 'hair', [0.094, 0.035, 0.011], [-0.059, 0.056, 0.101]);
  addBlock(head, 'hair', [0.024, 0.072, 0.150], [-0.106, 0.037, -0.024]);

  for (const side of [-1, 1]) {
    const name = side < 0 ? 'left' : 'right';
    const arm = addPivot(pelvis, `${name}Arm`, side * 0.142, 0.139);
    addBlock(arm, 'sweater', [0.071, 0.084, 0.079], [0, -0.035, 0]);
    const elbow = addPivot(arm, 'elbow', 0, -0.072);
    addBlock(elbow, 'skin', [0.061, 0.077, 0.069], [0, -0.035, 0]);

    const leg = addPivot(pelvis, `${name}Leg`, side * 0.051, 0);
    addBlock(leg, 'trousers', [0.085, legRig.upper + 0.009, 0.091], [0, -legRig.upper / 2, 0]).name = 'thigh';
    const knee = addPivot(leg, 'knee', 0, -legRig.upper);
    addBlock(knee, 'cuffs', [0.079, legRig.lower + 0.010, 0.085], [0, -legRig.lower / 2, 0]).name = 'shin';
    const ankle = addPivot(knee, 'ankle', 0, -legRig.lower);
    const boot = addPivot(ankle, 'boot', 0, -legRig.ankle);
    addBlock(boot, 'boots', [0.097, 0.040, 0.127], [0, 0.034, 0.013]);
    addBlock(boot, 'trim', [0.097, 0.014, 0.127], [0, 0.007, 0.013]);

    addBlock(head, 'face', [0.027, 0.026, 0.008], [side * 0.044, 0.006, 0.103]);
    addBlock(head, 'cheeks', [0.028, 0.014, 0.007], [side * 0.068, -0.028, 0.104]);
    addBlock(head, 'face', [0.009, 0.013, 0.008], [side * 0.021, -0.043, 0.103]);
  }

  addBlock(head, 'face', [0.039, 0.009, 0.008], [0, -0.049, 0.103]);
  return character;
}

export function createSurfaceCharacter(planet) {
  const character = createCharacter();
  const up = villageSpawn;
  const radiusAt = createTerrainSampler(planet);
  character.position.copy(up).multiplyScalar(radiusAt(up) - soleInset);

  // Keep the soles tangent to the planet and turn the face toward the viewer.
  const forward = new Vector3(0, 0, 1).applyQuaternion(villageRotation.clone().invert())
    .projectOnPlane(up).normalize().applyAxisAngle(up, -0.15);
  const right = new Vector3().crossVectors(up, forward);
  character.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, forward));

  return character;
}
