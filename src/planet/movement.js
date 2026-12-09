import { AnimationMixer, Matrix4, Quaternion, Vector3 } from 'three';
import { soleInset } from './character.js';
import { createTerrainSampler } from './terrain.js';

const angularSpeed = (2 * Math.PI) / 38;
const turnSpeed = 12;
const arrivalTolerance = 0.002;

export function createPlanetMovement(planet, character) {
  const sampleRadius = createTerrainSampler(planet);
  const mixer = new AnimationMixer(character);
  const walk = mixer.clipAction('walk');

  const initialPlanetRotation = planet.quaternion.clone();
  const initialPosition = character.position.clone();
  const initialCharacterRotation = character.quaternion.clone();
  const anchor = initialPosition.clone().normalize().applyQuaternion(initialPlanetRotation);
  const heading = initialPlanetRotation.clone().multiply(initialCharacterRotation);
  const desiredHeading = new Quaternion();

  const targetDirection = new Vector3();
  const axis = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const localUp = new Vector3();
  const basis = new Matrix4();
  const rotation = new Quaternion();
  const inversePlanetRotation = new Quaternion();
  let remainingAngle = 0;

  function stop() {
    remainingAngle = 0;
    walk.stop();
  }

  function walkTo(worldPoint) {
    planet.getWorldPosition(targetDirection);
    targetDirection.subVectors(worldPoint, targetDirection).normalize();
    remainingAngle = targetDirection.angleTo(anchor);
    if (remainingAngle < arrivalTolerance) {
      stop();
      return false;
    }

    rotation.setFromUnitVectors(targetDirection, anchor);
    axis.set(rotation.x, rotation.y, rotation.z).normalize();

    // The terrain rolls toward the anchor while the character faces the opposite way.
    forward.crossVectors(anchor, axis).normalize();
    right.crossVectors(anchor, forward).normalize();
    desiredHeading.setFromRotationMatrix(basis.makeBasis(right, anchor, forward));
    if (!walk.isRunning()) walk.reset().play();
    return true;
  }

  function update(deltaSeconds) {
    if (!remainingAngle) return false;

    const step = Math.min(angularSpeed * deltaSeconds, remainingAngle);
    planet.quaternion.premultiply(rotation.setFromAxisAngle(axis, step)).normalize();
    remainingAngle -= step;

    // Undo the globe's rotation for the character so its world-space anchor stays fixed.
    inversePlanetRotation.copy(planet.quaternion).invert();
    localUp.copy(anchor).applyQuaternion(inversePlanetRotation);
    character.position.copy(localUp).multiplyScalar(sampleRadius(localUp) - soleInset);

    const elapsed = step / angularSpeed;
    heading.rotateTowards(desiredHeading, turnSpeed * elapsed);
    character.quaternion.multiplyQuaternions(inversePlanetRotation, heading);

    mixer.update(elapsed);
    if (!remainingAngle) stop();
    return remainingAngle > 0;
  }

  function reset() {
    stop();
    planet.quaternion.copy(initialPlanetRotation);
    character.position.copy(initialPosition);
    character.quaternion.copy(initialCharacterRotation);
    heading.multiplyQuaternions(initialPlanetRotation, initialCharacterRotation);
  }

  return { walkTo, update, reset };
}
