import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { characterScale, legRig, soleInset } from './character.js';
import { planetRadius } from './terrain.js';

const stepLength = 0.144;
const stepHeight = 0.028;
const restStepTime = 0.15;
const down = new Vector3(0, -1, 0);
const pitchAxis = new Vector3(1, 0, 0);

export function createGait(character, sampleRadius) {
  const pelvis = character.getObjectByName('pelvis');
  const head = character.getObjectByName('head');
  const feet = ['left', 'right'].map((side) => {
    const hip = character.getObjectByName(`${side}Leg`);
    const knee = hip.getObjectByName('knee');
    const arm = character.getObjectByName(`${side}Arm`);
    return {
      hip, knee, arm, elbow: arm.getObjectByName('elbow'), boot: knee.getObjectByName('boot'),
      thigh: hip.getObjectByName('thigh'), shin: knee.getObjectByName('shin'),
      direction: new Vector3(), lift: 0, pitch: 0,
    };
  });

  const inverseCharacter = new Quaternion();
  const inversePelvis = new Quaternion();
  const inverseKnee = new Quaternion();
  const bootHeading = new Quaternion();
  const toeRotation = new Quaternion();
  const bootBasis = new Matrix4();
  const sole = new Vector3();
  const ankle = new Vector3();
  const kneePoint = new Vector3();
  const legAxis = new Vector3();
  const bend = new Vector3();
  const bootUp = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const targetFoot = new Vector3();
  const startFoot = new Vector3();
  const endFoot = new Vector3();
  let stride = null;
  let nextFoot = 0;
  let phase = 0;
  let sway = 0;
  let rise = 1;
  let blend = 0;
  let firstStep = true;

  function footTarget(out, foot, up, travelRight, ahead = 0) {
    return out.copy(up).applyAxisAngle(travelRight, ahead / planetRadius)
      .addScaledVector(travelRight, foot.hip.position.x * characterScale / planetRadius).normalize();
  }

  function startStep(index, length, up, travelRight, ahead, walking) {
    const foot = feet[index];
    startFoot.copy(foot.direction);
    footTarget(endFoot, foot, up, travelRight, ahead);
    stride = { index, length, walking, progress: 0, lift: foot.lift, pitch: foot.pitch };
  }

  function advanceStep(amount) {
    stride.progress = Math.min(stride.progress + amount, stride.length);
    const fraction = stride.progress / stride.length;
    const ease = MathUtils.smootherstep(fraction, 0, 1);
    const swing = Math.sin(fraction * Math.PI) ** 2;
    const foot = feet[stride.index];
    foot.direction.lerpVectors(startFoot, endFoot, ease).normalize();
    foot.lift = stride.lift * (1 - ease) + swing * (stride.walking ? stepHeight : 0.011);
    foot.pitch = stride.pitch * (1 - ease) + (stride.walking ? 0.24 * swing * Math.sin(fraction * Math.PI * 2) : 0);
    if (stride.walking) phase = (stride.index + fraction) / 2;

    if (fraction === 1) {
      foot.lift = 0;
      foot.pitch = 0;
      nextFoot = 1 - stride.index;
      stride = null;
    }
  }

  function walk(distance, remaining, up, travelRight) {
    let left = distance;
    while (left > 1e-7) {
      if (!stride?.walking) {
        const length = Math.min(firstStep ? stepLength * 0.56 : stepLength, left + remaining);
        // Each stance foot stays fixed in planet space until its next swing.
        const ahead = Math.max(0, length - left) + Math.min(stepLength / 2, Math.max(0, left + remaining - length));
        startStep(stride?.index ?? nextFoot, length, up, travelRight, ahead, true);
        firstStep = false;
      }
      const advance = Math.min(left, stride.length - stride.progress);
      advanceStep(advance);
      left -= advance;
    }
  }

  function settle(delta, up, headingRight) {
    firstStep = true;
    if (stride?.walking) startStep(stride.index, restStepTime, up, headingRight, 0, false);
    if (!stride) {
      let farthest = 0.0012;
      let index = -1;
      for (const [side, foot] of feet.entries()) {
        const error = foot.direction.distanceTo(footTarget(targetFoot, foot, up, headingRight));
        if (error > farthest) {
          index = side;
          farthest = error;
        }
      }
      if (index !== -1) startStep(index, restStepTime, up, headingRight, 0, false);
    }
    if (stride) advanceStep(delta);
  }

  function poseLeg(foot) {
    const { hip, knee, boot, thigh, shin, direction } = foot;
    const radius = sampleRadius(direction) - soleInset + foot.lift;
    sole.copy(direction).multiplyScalar(radius).sub(character.position).applyQuaternion(inverseCharacter)
      .divideScalar(characterScale).sub(pelvis.position).applyQuaternion(inversePelvis);
    bootUp.copy(direction).applyQuaternion(inverseCharacter).applyQuaternion(inversePelvis);
    ankle.copy(sole).addScaledVector(bootUp, legRig.ankle);

    // Solve the two block segments toward the ankle with the knee bending forward.
    legAxis.subVectors(ankle, hip.position);
    const length = Math.max(legAxis.length(), 0.01);
    legAxis.normalize();
    const stretch = Math.max(1, length / (legRig.upper + legRig.lower - 0.001));
    const upper = legRig.upper * stretch;
    const lower = legRig.lower * stretch;
    const along = Math.min(upper, (upper ** 2 + length ** 2 - lower ** 2) / (2 * length));
    bend.set(0, 0, 1).projectOnPlane(legAxis).normalize();
    kneePoint.copy(hip.position).addScaledVector(legAxis, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));

    hip.quaternion.setFromUnitVectors(down, legAxis.subVectors(kneePoint, hip.position).normalize());
    thigh.scale.y = upper + 0.009;
    thigh.position.y = -upper / 2;
    knee.position.y = -upper;
    inverseKnee.copy(hip.quaternion).invert();
    knee.quaternion.setFromUnitVectors(down, legAxis.subVectors(ankle, kneePoint).applyQuaternion(inverseKnee).normalize());
    shin.scale.y = ankle.distanceTo(kneePoint) + 0.010;
    shin.position.y = -(shin.scale.y - 0.010) / 2;

    inverseKnee.premultiply(bootHeading.copy(knee.quaternion).invert());
    boot.position.copy(sole).sub(kneePoint).applyQuaternion(inverseKnee);
    forward.set(0, 0, 1).projectOnPlane(bootUp).normalize();
    right.crossVectors(bootUp, forward).normalize();
    bootHeading.setFromRotationMatrix(bootBasis.makeBasis(right, bootUp, forward));
    boot.quaternion.multiplyQuaternions(inverseKnee, bootHeading).multiply(toeRotation.setFromAxisAngle(pitchAxis, foot.pitch));
  }

  function pose() {
    pelvis.position.set(-sway * blend * 0.014, legRig.hip - blend * (0.023 + rise * 0.010), 0);
    pelvis.rotation.set(0.048 * blend, sway * blend * 0.062, sway * blend * 0.059);
    head.rotation.set(-0.026 * blend, -0.041 * sway * blend, -0.044 * sway * blend);
    inverseCharacter.copy(character.quaternion).invert();
    inversePelvis.copy(pelvis.quaternion).invert();

    for (const [index, foot] of feet.entries()) {
      const swing = (index === 0 ? sway : -sway) * blend;
      foot.arm.rotation.set(0.31 * swing, 0, (index === 0 ? -1 : 1) * (0.048 + 0.038 * blend));
      foot.elbow.rotation.x = -0.10 * blend + 0.13 * swing;
      poseLeg(foot);
    }
  }

  function reset(up, headingRight) {
    stride = null;
    phase = 0;
    sway = 0;
    rise = 1;
    blend = 0;
    nextFoot = 0;
    firstStep = true;
    for (const foot of feet) {
      footTarget(foot.direction, foot, up, headingRight);
      foot.lift = 0;
      foot.pitch = 0;
    }
    pose();
  }

  function update(delta, distance, remaining, effort, up, travelRight, headingRight) {
    blend = MathUtils.damp(blend, effort, 16, delta);
    if (distance > 1e-7) walk(distance, remaining, up, travelRight);
    else settle(delta, up, headingRight);
    sway = MathUtils.damp(sway, Math.sin(phase * Math.PI * 2), 29, delta);
    rise = MathUtils.damp(rise, Math.cos(phase * Math.PI * 4), 39, delta);
    if (!effort && blend < 0.004) blend = 0;
    pose();
    return !!stride || blend > 0 || feet.some(foot =>
      foot.direction.distanceTo(footTarget(targetFoot, foot, up, headingRight)) > 0.0012);
  }

  return { update, reset };
}
