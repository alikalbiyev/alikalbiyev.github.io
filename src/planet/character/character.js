import { BoxGeometry, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from 'three';
import { addJacketDetails, addPortrait, skinTone } from './character-art.js';
import { villageRotation, villageSpawn } from '../environment/landscape.js';
import { createTerrainSampler } from '../environment/terrain.js';

export const characterScale = 0.60;
export const soleInset = 0.005 * characterScale;
export const characterClearance = 0.10 * characterScale;
export const legRig = { hip: 0.228, upper: 0.094, lower: 0.091, ankle: 0.046 };

const palette = {
  skin: skinTone,
  jacket: '#28292d',
  sleeve: '#292a30',
  shirt: '#f4efe4',
  pants: '#292a2e',
  trouserHem: '#27282c',
  shoe: '#222326',
  toe: '#2d2d31',
  sole: '#191b1d',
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

function createCharacter() {
  const character = new Group();
  character.name = 'Paper explorer';
  character.scale.setScalar(characterScale);
  const pelvis = addPivot(character, 'pelvis', 0, legRig.hip);

  addBlock(pelvis, 'pants', [0.191, 0.045, 0.125], [0, 0.005, 0]);
  addBlock(pelvis, 'jacket', [0.217, 0.160, 0.134], [0, 0.085, 0]);
  addBlock(pelvis, 'skin', [0.095, 0.025, 0.094], [0, 0.169, 0]);
  addJacketDetails(pelvis);

  const head = addPivot(pelvis, 'head', 0, 0.242);
  addPortrait(head);

  for (const side of [-1, 1]) {
    const name = side < 0 ? 'left' : 'right';
    const arm = addPivot(pelvis, `${name}Arm`, side * 0.142, 0.139);
    addBlock(arm, 'jacket', [0.071, 0.084, 0.079], [0, -0.035, 0]);
    const elbow = addPivot(arm, 'elbow', 0, -0.072);
    addBlock(elbow, 'sleeve', [0.061, 0.056, 0.069], [0, -0.0245, 0]);
    addBlock(elbow, 'shirt', [0.056, 0.009, 0.064], [0, -0.056, 0]);
    addBlock(elbow, 'skin', [0.050, 0.019, 0.056], [0, -0.064, 0]);

    const leg = addPivot(pelvis, `${name}Leg`, side * 0.051, 0);
    addBlock(leg, 'pants', [0.085, legRig.upper + 0.009, 0.091], [0, -legRig.upper / 2, 0]).name = 'thigh';
    const knee = addPivot(leg, 'knee', 0, -legRig.upper);
    addBlock(knee, 'trouserHem', [0.079, legRig.lower + 0.010, 0.085], [0, -legRig.lower / 2, 0]).name = 'shin';
    const ankle = addPivot(knee, 'ankle', 0, -legRig.lower);
    const boot = addPivot(ankle, 'boot', 0, -legRig.ankle);
    addBlock(boot, 'shoe', [0.097, 0.040, 0.127], [0, 0.034, 0.013]);
    addBlock(boot, 'toe', [0.087, 0.010, 0.049], [0, 0.047, 0.051]);
    addBlock(boot, 'sole', [0.097, 0.014, 0.127], [0, 0.007, 0.013]);
  }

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

export function createCharacterBatch(character) {
  const blocks = [];
  character.traverse(part => {
    if (part.isMesh && part.geometry === cube) blocks.push(part);
  });
  const mesh = new InstancedMesh(cube, new MeshLambertMaterial(), blocks.length);
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  mesh.frustumCulled = false;
  mesh.visible = false;
  for (const [index, block] of blocks.entries()) {
    mesh.setColorAt(index, block.material.color);
  }
  return {
    mesh,
    setActive(active) {
      mesh.visible = active;
      // The rig keeps the same world transforms and picking geometry.
      for (const block of blocks) block.visible = !active;
    },
    update() {
      if (!mesh.visible) return;
      for (let index = 0; index < blocks.length; index++) mesh.setMatrixAt(index, blocks[index].matrixWorld);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
