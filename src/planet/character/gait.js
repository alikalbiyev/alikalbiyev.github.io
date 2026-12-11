import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { characterScale, legRig, soleInset } from './character.js';
import { planetRadius } from '../environment/terrain.js';

const stepLength = 0.134;
const stepHeight = 0.025;
const swingSamples = 8;
const restStepTime = 0.15;
const fullReach = legRig.upper + legRig.lower - 0.004;
const foldedReach = 0.060;
const pelvisTravel = 0.043;
const down = new Vector3(0, -1, 0);
const pitchAxis = new Vector3(1, 0, 0);
const forwardAxis = new Vector3(0, 0, 1);

function smoothMinimum(a, b) {
  const range = 0.024;
  const overlap = Math.max(0, range - Math.abs(a - b)) / range;
  return Math.min(a, b) - overlap * overlap * range / 4;
}

export function createGait(character, sampleRadius, onFootfall) {
  const pelvis = character.getObjectByName('pelvis');
  const head = character.getObjectByName('head');
  const feet = ['left', 'right'].map((side) => {
    const hip = character.getObjectByName(`${side}Leg`);
    const knee = hip.getObjectByName('knee');
    const arm = character.getObjectByName(`${side}Arm`);
    return {
      hip, knee, arm, elbow: arm.getObjectByName('elbow'), ankle: knee.getObjectByName('ankle'),
      direction: new Vector3(), heading: new Quaternion(), bootRotation: new Quaternion(),
      ankleTarget: new Vector3(), hipOffset: new Vector3(), radius: 0, lift: 0, pitch: 0,
    };
  });

  const inverseCharacter = new Quaternion();
  const inversePelvis = new Quaternion();
  const inverseKnee = new Quaternion();
  const toeRotation = new Quaternion();
  const bootBasis = new Matrix4();
  const ankle = new Vector3();
  const kneePoint = new Vector3();
  const legAxis = new Vector3();
  const bend = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const reachShift = new Vector3();
  const offset = new Vector3();
  const targetFoot = new Vector3();
  const targetHeading = new Quaternion();
  const startFoot = new Vector3();
  const endFoot = new Vector3();
  const startHeading = new Quaternion();
  const endHeading = new Quaternion();
  const swingRadii = new Float64Array(swingSamples + 1);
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

  function footHeading(out, direction, travelRight) {
    right.copy(travelRight).projectOnPlane(direction).normalize();
    forward.crossVectors(right, direction);
    return out.setFromRotationMatrix(bootBasis.makeBasis(right, direction, forward));
  }

  function startStep(index, length, up, travelRight, ahead, walking) {
    const foot = feet[index];
    startFoot.copy(foot.direction);
    startHeading.copy(foot.heading);
    footTarget(endFoot, foot, up, travelRight, ahead);
    footHeading(endHeading, endFoot, travelRight);
    // Blend through the sampled ground heights so the sole clears the deck lip smoothly.
    swingRadii[0] = foot.radius;
    for (let index = 1; index <= swingSamples; index++) {
      const ease = MathUtils.smoothstep(index / swingSamples, 0, 1);
      const between = targetFoot.lerpVectors(startFoot, endFoot, ease).normalize();
      swingRadii[index] = sampleRadius(between) - soleInset;
    }
    stride = { index, length, walking, progress: 0, lift: foot.lift, pitch: foot.pitch };
  }

  function advanceStep(amount) {
    stride.progress = Math.min(stride.progress + amount, stride.length);
    const fraction = stride.progress / stride.length;
    const ease = MathUtils.smoothstep(fraction, 0, 1);
    const swing = Math.sin(fraction * Math.PI) ** 1.6;
    const foot = feet[stride.index];
    const sample = fraction * swingSamples;
    const interval = Math.min(swingSamples - 1, Math.floor(sample));
    foot.direction.lerpVectors(startFoot, endFoot, ease).normalize();
    foot.heading.slerpQuaternions(startHeading, endHeading, ease);
    foot.radius = MathUtils.lerp(swingRadii[interval], swingRadii[interval + 1],
      MathUtils.smoothstep(sample - interval, 0, 1));
    foot.lift = stride.lift * (1 - ease) + swing * (stride.walking ? stepHeight : 0.011);
    foot.pitch = stride.pitch * (1 - ease) + (stride.walking ? 0.24 * swing * Math.sin(fraction * Math.PI * 2) : 0);
    if (stride.walking) phase = (stride.index + fraction) / 2;

    if (fraction === 1) {
      foot.lift = 0;
      foot.pitch = 0;
      if (stride.walking) onFootfall?.(foot.direction);
      nextFoot = 1 - stride.index;
      stride = null;
    }
  }

  function walk(distance, remaining, up, travelRight) {
    let left = distance;
    while (left > 1e-7) {
      if (!stride?.walking) {
        const index = stride?.index ?? nextFoot;
        let length = firstStep ? stepLength * 0.56 : stepLength;
        // Each stance foot stays fixed in planet space until its next swing.
        const landing = Math.min(remaining, Math.max(0, length - left) + stepLength / 2);
        const target = footTarget(targetFoot, feet[index], up, travelRight, landing);
        const levelChange = Math.abs(sampleRadius(target) - soleInset - feet[1 - index].radius);
        const shorten = 1 - 0.36 * MathUtils.smoothstep(levelChange, 0.034, 0.095);
        length *= shorten;
        const ahead = Math.min(remaining, Math.max(0, length - left) + stepLength * shorten / 2);
        startStep(index, length, up, travelRight, ahead, true);
        firstStep = false;
      }
      const advance = Math.min(left, stride.length - stride.progress);
      advanceStep(advance);
      left -= advance;
    }
  }

  function restError(foot, up, headingRight) {
    footTarget(targetFoot, foot, up, headingRight);
    footHeading(targetHeading, targetFoot, headingRight);
    return Math.max(foot.direction.distanceTo(targetFoot), foot.heading.angleTo(targetHeading) * 0.024);
  }

  function settle(delta, up, headingRight) {
    firstStep = true;
    if (stride?.walking) startStep(stride.index, restStepTime, up, headingRight, 0, false);
    if (!stride) {
      let farthest = 0.0012;
      let index = -1;
      for (const [side, foot] of feet.entries()) {
        const error = restError(foot, up, headingRight);
        if (error > farthest) {
          index = side;
          farthest = error;
        }
      }
      if (index !== -1) startStep(index, restStepTime, up, headingRight, 0, false);
    }
    if (stride) advanceStep(delta);
  }

  function sampleFoot(foot) {
    const { direction, heading, bootRotation, ankleTarget, hipOffset } = foot;
    forward.copy(forwardAxis).applyQuaternion(heading).projectOnPlane(direction).normalize();
    right.crossVectors(direction, forward).normalize();
    bootRotation.setFromRotationMatrix(bootBasis.makeBasis(right, direction, forward))
      .premultiply(inverseCharacter).multiply(toeRotation.setFromAxisAngle(pitchAxis, foot.pitch));
    ankleTarget.copy(direction).multiplyScalar(foot.radius + foot.lift).sub(character.position)
      .applyQuaternion(inverseCharacter).divideScalar(characterScale)
      .addScaledVector(offset.copy(down).applyQuaternion(bootRotation), -legRig.ankle);
    hipOffset.copy(foot.hip.position).applyQuaternion(pelvis.quaternion);
  }

  function fitPelvis() {
    reachShift.set(0, 0, 0);
    for (const foot of feet) {
      offset.copy(foot.ankleTarget).sub(foot.hipOffset).sub(pelvis.position);
      offset.y = 0;
      reachShift.add(offset.setLength(Math.max(0, offset.length() - 0.149)));
    }
    pelvis.position.add(reachShift.clampLength(0, pelvisTravel));

    // Bring the hips toward the planted feet before solving either fixed-length leg.
    let lowest = -Infinity;
    for (const foot of feet) {
      offset.copy(foot.ankleTarget).sub(foot.hipOffset);
      const lateral = (offset.x - pelvis.position.x) ** 2 + (offset.z - pelvis.position.z) ** 2;
      const vertical = Math.sqrt(Math.max(0, fullReach ** 2 - lateral));
      pelvis.position.y = smoothMinimum(pelvis.position.y, offset.y + vertical);
      lowest = Math.max(lowest, offset.y + 0.035);
    }
    if (pelvis.position.y < lowest) {
      pelvis.position.y = lowest;
      // Across a step in the terrain, shift weight toward the lower foot if lowering
      // the hips farther would put them below the higher foot.
      for (const foot of feet) {
        offset.copy(foot.ankleTarget).sub(foot.hipOffset).sub(pelvis.position);
        const allowed = Math.sqrt(Math.max(0, fullReach ** 2 - offset.y ** 2));
        offset.y = 0;
        pelvis.position.add(offset.setLength(MathUtils.clamp(offset.length() - allowed, 0, pelvisTravel)));
      }
    }
  }

  function poseLeg(foot) {
    const { hip, knee } = foot;
    ankle.copy(foot.ankleTarget).sub(pelvis.position).applyQuaternion(inversePelvis);
    legAxis.subVectors(ankle, hip.position);
    const length = MathUtils.clamp(legAxis.length(), foldedReach, fullReach);
    if (legAxis.lengthSq() < 1e-8) legAxis.copy(down);
    else legAxis.normalize();
    ankle.copy(hip.position).addScaledVector(legAxis, length);

    const { upper, lower } = legRig;
    const along = (upper ** 2 + length ** 2 - lower ** 2) / (2 * length);
    bend.copy(forwardAxis).projectOnPlane(legAxis).normalize();
    kneePoint.copy(hip.position).addScaledVector(legAxis, along)
      .addScaledVector(bend, Math.sqrt(Math.max(0, upper ** 2 - along ** 2)));

    hip.quaternion.setFromUnitVectors(down, legAxis.subVectors(kneePoint, hip.position).normalize());
    inverseKnee.copy(hip.quaternion).invert();
    knee.quaternion.setFromUnitVectors(down, legAxis.subVectors(ankle, kneePoint).applyQuaternion(inverseKnee).normalize());

    foot.ankle.quaternion.copy(knee.quaternion).invert().multiply(inverseKnee)
      .multiply(inversePelvis).multiply(foot.bootRotation);
  }

  function pose() {
    const support = ((feet[0].radius + feet[1].radius) / 2 - character.position.length()) / characterScale;
    pelvis.position.set(-sway * blend * 0.014, legRig.hip - blend * (0.042 + rise * 0.005) + support, 0);
    pelvis.rotation.set(0.048 * blend, sway * blend * 0.062, sway * blend * 0.059);
    head.rotation.set(-0.026 * blend, -0.041 * sway * blend, -0.044 * sway * blend);
    inverseCharacter.copy(character.quaternion).invert();
    inversePelvis.copy(pelvis.quaternion).invert();
    for (const foot of feet) sampleFoot(foot);
    fitPelvis();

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
      footHeading(foot.heading, foot.direction, headingRight);
      foot.radius = sampleRadius(foot.direction) - soleInset;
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
    return !!stride || blend > 0 || feet.some(foot => restError(foot, up, headingRight) > 0.0012);
  }

  return { update, reset };
}
