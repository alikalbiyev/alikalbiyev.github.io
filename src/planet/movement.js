import { AnimationMixer, MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { soleInset } from './character.js';
import { createGait, strideLength } from './gait.js';
import { bridgeDeckHeight } from './landscape.js';
import { createTerrainSampler, planetRadius } from './terrain.js';

const walkingSpeed = 0.62;
const acceleration = 3.2;
const turnSpeed = 8;
const arrivalTolerance = 0.002;

export function createPlanetMovement(planet, character, navigation) {
  const groundRadius = createTerrainSampler(planet);
  const sampleRadius = direction => groundRadius(direction) + bridgeDeckHeight(direction);
  const gait = createGait(character, sampleRadius);
  const mixer = new AnimationMixer(character);
  const walk = mixer.clipAction('walk');
  const clipDuration = walk.getClip().duration;

  const initialPlanetRotation = planet.quaternion.clone();
  const initialPosition = character.position.clone();
  const initialCharacterRotation = character.quaternion.clone();
  const anchor = initialPosition.clone().normalize().applyQuaternion(initialPlanetRotation);
  const heading = initialPlanetRotation.clone().multiply(initialCharacterRotation);
  const desiredHeading = new Quaternion();

  const targetDirection = new Vector3();
  const nextDestination = new Vector3();
  const axis = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const localUp = new Vector3();
  const localRight = new Vector3();
  const basis = new Matrix4();
  const rotation = new Quaternion();
  const inversePlanetRotation = new Quaternion();
  let remainingAngle = 0;
  let speed = 0;
  let strideDistance = 0;
  let hasNextDestination = false;
  let waypoints = [];

  function stop() {
    remainingAngle = 0;
    speed = 0;
    strideDistance = 0;
    walk.stop();
    localUp.copy(character.position).normalize();
    localRight.set(1, 0, 0).applyQuaternion(character.quaternion);
    gait.pose(0, 0, localUp, localRight);
  }

  function aim(destination) {
    targetDirection.copy(destination).applyQuaternion(planet.quaternion);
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

  function continueRoute() {
    while (waypoints.length) {
      if (aim(waypoints.shift())) return true;
    }
    stop();
    return false;
  }

  function planRoute(destination) {
    waypoints = navigation.findPath(localUp.copy(character.position).normalize(), destination);
    return continueRoute();
  }

  function walkTo(worldPoint) {
    planet.worldToLocal(targetDirection.copy(worldPoint)).normalize();
    if (!navigation.isWalkable(targetDirection)) return false;
    nextDestination.copy(targetDirection);
    if (speed > 0) {
      hasNextDestination = true;
      return true;
    }

    hasNextDestination = false;
    return planRoute(nextDestination);
  }

  function update(deltaSeconds) {
    if (!remainingAngle) return false;
    if (deltaSeconds <= 0) return true;

    heading.rotateTowards(desiredHeading, turnSpeed * deltaSeconds);
    const distanceLeft = remainingAngle * planetRadius;
    // Brake before turning to a new destination, and ease down on the final step.
    const shouldBrake = hasNextDestination || heading.angleTo(desiredHeading) > 0.12;
    const targetSpeed = shouldBrake ? 0 : Math.min(walkingSpeed, Math.sqrt(2 * acceleration * distanceLeft));
    const speedChange = acceleration * deltaSeconds;
    const nextSpeed = speed + MathUtils.clamp(targetSpeed - speed, -speedChange, speedChange);
    const distance = Math.min(distanceLeft, (speed + nextSpeed) * 0.5 * deltaSeconds);
    speed = nextSpeed;
    strideDistance = (strideDistance + distance) % strideLength;

    const step = distance / planetRadius;
    planet.quaternion.premultiply(rotation.setFromAxisAngle(axis, step)).normalize();
    remainingAngle = distance >= distanceLeft - 1e-8 ? 0 : remainingAngle - step;

    // Undo the globe's rotation for the character so its world-space anchor stays fixed.
    inversePlanetRotation.copy(planet.quaternion).invert();
    localUp.copy(anchor).applyQuaternion(inversePlanetRotation);
    character.position.copy(localUp).multiplyScalar(sampleRadius(localUp) - soleInset);
    character.quaternion.multiplyQuaternions(inversePlanetRotation, heading);

    const gaitWeight = MathUtils.smoothstep(speed, 0, 0.24);
    walk.setEffectiveWeight(gaitWeight);
    mixer.update(distance * clipDuration / strideLength);
    if (gaitWeight) localRight.copy(right).applyQuaternion(inversePlanetRotation);
    else localRight.set(1, 0, 0).applyQuaternion(character.quaternion);
    gait.pose(strideDistance, gaitWeight, localUp, localRight);

    if (hasNextDestination && (!speed || !remainingAngle)) {
      hasNextDestination = false;
      speed = 0;
      return planRoute(nextDestination);
    }
    if (!remainingAngle) {
      speed = 0;
      return continueRoute();
    }
    return true;
  }

  function pause() {
    hasNextDestination = false;
    waypoints = [];
    stop();
  }

  function restore({ position, orientation, planetRotation }) {
    planet.quaternion.fromArray(planetRotation);
    character.position.fromArray(position);
    character.quaternion.fromArray(orientation);
    heading.multiplyQuaternions(planet.quaternion, character.quaternion);
    pause();
  }

  function reset() {
    pause();
    planet.quaternion.copy(initialPlanetRotation);
    character.position.copy(initialPosition);
    character.quaternion.copy(initialCharacterRotation);
    heading.multiplyQuaternions(initialPlanetRotation, initialCharacterRotation);
    gait.reset();
  }

  return { walkTo, update, reset, pause, restore };
}
