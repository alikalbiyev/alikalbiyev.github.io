import {
  AnimationClip, BoxGeometry, Group, InterpolateSmooth, Matrix4, Mesh, MeshLambertMaterial,
  NumberKeyframeTrack, Raycaster, Vector3,
} from 'three';
import { terrainRadiusAt } from './terrain.js';

const palette = {
  skin: '#f1bd96',
  hair: '#705046',
  face: '#482f30',
  cheeks: '#dc8c7f',
  sweater: '#d88c79',
  pocket: '#e5aa92',
  trousers: '#8292b1',
  boots: '#586982',
  trim: '#fbebcb',
};

const materials = Object.fromEntries(
  Object.entries(palette).map(([name, color]) => [name, new MeshLambertMaterial({ color })]),
);
const cube = new BoxGeometry();

const walkTimes = [0, 0.2, 0.4, 0.6, 0.8];
const limbSwings = { leftLeg: 0.52, rightLeg: -0.52, leftArm: -0.38, rightArm: 0.38 };
const walkTracks = Object.entries(limbSwings).map(([limb, swing]) => new NumberKeyframeTrack(
  `${limb}.rotation[x]`, walkTimes, [0, swing, 0, -swing, 0], InterpolateSmooth,
));
const walk = new AnimationClip('walk', -1, walkTracks);

function addBlock(parent, material, size, position) {
  const block = new Mesh(cube, materials[material]);
  block.scale.set(...size);
  block.position.set(...position);
  parent.add(block);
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
  character.animations.push(walk);

  addBlock(character, 'sweater', [0.234, 0.166, 0.137], [0, 0.263, 0]);
  addBlock(character, 'trim', [0.084, 0.019, 0.009], [0, 0.33, 0.069]);
  addBlock(character, 'pocket', [0.049, 0.038, 0.008], [0.055, 0.257, 0.069]);

  const head = addPivot(character, 'head', 0, 0.453);
  addBlock(head, 'skin', [0.244, 0.216, 0.214], [0, 0, 0]);
  addBlock(head, 'hair', [0.252, 0.049, 0.223], [0, 0.094, -0.001]);
  addBlock(head, 'hair', [0.097, 0.04, 0.012], [-0.063, 0.069, 0.107]);
  addBlock(head, 'hair', [0.024, 0.082, 0.16], [-0.112, 0.044, -0.025]);

  for (const side of [-1, 1]) {
    const name = side < 0 ? 'left' : 'right';
    const arm = addPivot(character, `${name}Arm`, side * 0.164, 0.327);
    addBlock(arm, 'sweater', [0.076, 0.093, 0.093], [0, -0.04, 0]);
    addBlock(arm, 'skin', [0.067, 0.075, 0.079], [0, -0.122, 0]);

    const leg = addPivot(character, `${name}Leg`, side * 0.058, 0.18);
    addBlock(leg, 'trousers', [0.102, 0.129, 0.107], [0, -0.061, 0]);
    addBlock(leg, 'boots', [0.107, 0.044, 0.137], [0, -0.142, 0.016]);
    addBlock(leg, 'trim', [0.107, 0.016, 0.137], [0, -0.172, 0.016]);

    addBlock(head, 'face', [0.024, 0.024, 0.008], [side * 0.046, 0.012, 0.108]);
    addBlock(head, 'cheeks', [0.029, 0.014, 0.007], [side * 0.071, -0.026, 0.109]);
    addBlock(head, 'face', [0.009, 0.013, 0.008], [side * 0.022, -0.042, 0.108]);
  }

  addBlock(head, 'face', [0.04, 0.009, 0.008], [0, -0.049, 0.108]);
  return character;
}

export function createSurfaceCharacter(planet) {
  const character = createCharacter();
  const up = new Vector3(0.14, 0.84, 0.5).normalize();
  const radius = terrainRadiusAt(up);
  const origin = planet.localToWorld(up.clone().multiplyScalar(radius + 0.25));
  const inward = planet.getWorldPosition(new Vector3()).sub(origin).normalize();
  const [surface] = new Raycaster(origin, inward).intersectObject(planet, false);

  character.position.copy(surface ? planet.worldToLocal(surface.point) : up.clone().multiplyScalar(radius));
  character.position.addScaledVector(up, -0.005);

  // Keep the soles tangent to the planet and turn the face toward the viewer.
  const forward = new Vector3(0, 0, 1).projectOnPlane(up).normalize().applyAxisAngle(up, -0.15);
  const right = new Vector3().crossVectors(up, forward);
  character.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, forward));

  return character;
}
