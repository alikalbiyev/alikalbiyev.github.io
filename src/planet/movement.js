import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { characterClearance, soleInset } from './character.js';
import { createGait } from './gait.js';
import { bridgeDeckHeight, landmarks } from './landscape.js';
import { libraryEnvelope } from './library.js';
import { pavilionApproach, pavilionEnvelope, pavilionSite } from './pavilion-site.js';
import { postboxEnvelope, postboxSite } from './postbox-site.js';
import { createTerrainSampler, planetRadius } from './terrain.js';
import { createWalkRoute } from './walk-route.js';
import { workshopDeckHeight, workshopEnvelope, workshopSite } from './workshop-site.js';

const walkingSpeed = 0.744;
const acceleration = 3.6;
const turnSpeed = 8;
const arrivalTolerance = 0.0042;
const library = landmarks.find(landmark => landmark.design === 'library');
const rebuilt = [
  [library, libraryEnvelope], [workshopSite, workshopEnvelope], [pavilionSite, pavilionEnvelope, pavilionApproach],
  [postboxSite, postboxEnvelope],
].map(([site, envelope, approach = site.approach]) => ({
  site, approach, reach: Math.cos((Math.hypot(envelope.width, envelope.depth) / 2
    + Math.SQRT2 * characterClearance) / planetRadius),
}));

export function createPlanetMovement(planet, character, navigation, { onFootfall, onMovementStop } = {}) {
  const groundRadius = createTerrainSampler(planet);
  const sampleRadius = direction => {
    const ground = groundRadius(direction);
    return ground + bridgeDeckHeight(direction) + workshopDeckHeight(direction, ground);
  };
  const gait = createGait(character, sampleRadius, onFootfall);

  const initialPlanetRotation = planet.quaternion.clone();
  const initialPosition = character.position.clone();
  const initialCharacterRotation = character.quaternion.clone();
  const heading = character.quaternion;
  const desiredHeading = new Quaternion();

  const requestedDestination = new Vector3();
  const nextDestination = new Vector3();
  const incoming = new Vector3();
  const outgoing = new Vector3();
  const lead = new Vector3();
  const travelForward = new Vector3();
  const ahead = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const localUp = new Vector3();
  const nextUp = new Vector3();
  const localRight = new Vector3();
  const headingRight = new Vector3();
  const basis = new Matrix4();
  const transport = new Quaternion();
  let route = null;
  let distanceAlong = 0;
  let speed = 0;
  let settling = false;
  let hasNextDestination = false;

  function idleDirections() {
    localUp.copy(character.position).normalize();
    headingRight.set(1, 0, 0).applyQuaternion(character.quaternion);
  }

  function resetGait() {
    idleDirections();
    gait.reset(localUp, headingRight);
  }

  function planRoute(from, destination) {
    const waypoints = navigation.findPath(from, destination);
    if (!waypoints.length) return null;
    return createWalkRoute(from, waypoints, navigation.clear);
  }

  function startRoute(next) {
    route = next?.length >= arrivalTolerance ? next : null;
    distanceAlong = 0;
    hasNextDestination = false;
    settling = !route;
    if (!route) {
      speed = 0;
      onMovementStop?.();
    }
  }

  function carryHeading(from, next) {
    const distance = Math.min(speed * 0.2, next.length * 0.3, route.length - distanceAlong);
    if (distance < 0.02) return next;
    route.position(distanceAlong + distance, lead);
    if (!navigation.clear(from, lead)) return next;

    const waypoints = navigation.findPath(lead, requestedDestination);
    if (!waypoints.length) return next;
    const continued = createWalkRoute(from, [lead, ...waypoints], navigation.clear);
    return continued.length <= next.length + 0.16 ? continued : next;
  }

  function walkTo(localDirection) {
    requestedDestination.copy(localDirection);
    const from = character.position.clone().normalize();
    let next = planRoute(from, requestedDestination);
    if (!next) return false;

    if (route && speed > 0.08) {
      const change = route.direction(distanceAlong, incoming).angleTo(next.direction(0, outgoing));
      if (change > 1.8 || next.length < arrivalTolerance) {
        // A near reversal needs a short brake, but ordinary redirects keep moving.
        nextDestination.copy(requestedDestination);
        hasNextDestination = true;
        return true;
      }
      if (change > 0.1) next = carryHeading(from, next);
    }

    startRoute(next);
    return true;
  }

  function update(deltaSeconds) {
    if (deltaSeconds <= 0) return !!route || settling;
    if (!route) {
      if (!settling) return false;
      idleDirections();
      settling = gait.update(deltaSeconds, 0, 0, 0, localUp, headingRight, headingRight);
      return settling;
    }

    const distanceLeft = route.length - distanceAlong;
    localUp.copy(character.position).normalize();
    route.direction(distanceAlong, travelForward);
    route.direction(distanceAlong + 0.14, ahead);
    const bend = travelForward.angleTo(ahead);
    forward.copy(travelForward).lerp(ahead, 0.35).projectOnPlane(localUp).normalize();
    right.crossVectors(localUp, forward).normalize();
    desiredHeading.setFromRotationMatrix(basis.makeBasis(right, localUp, forward));

    const turnLeft = heading.angleTo(desiredHeading);
    const turn = Math.min(turnSpeed * deltaSeconds, turnLeft * (1 - Math.exp(-14 * deltaSeconds)));
    if (turnLeft < 0.004) heading.copy(desiredHeading);
    else heading.rotateTowards(desiredHeading, turn);
    const alignment = speed < 0.06
      ? 1 - MathUtils.smoothstep(turnLeft, 0.16, 0.58)
      : 1 - 0.48 * MathUtils.smoothstep(turnLeft, 0.30, 1.25);
    const cornerPace = 1 - 0.46 * MathUtils.smoothstep(bend, 0.18, 1.35);
    const targetSpeed = hasNextDestination ? 0
      : Math.min(walkingSpeed * alignment, walkingSpeed * cornerPace, Math.sqrt(2 * acceleration * distanceLeft));
    const speedChange = acceleration * deltaSeconds;
    const nextSpeed = speed + MathUtils.clamp(targetSpeed - speed, -speedChange, speedChange);
    const distance = Math.min(distanceLeft, (speed + nextSpeed) * 0.5 * deltaSeconds);
    speed = nextSpeed;

    distanceAlong += distance;
    route.position(distanceAlong, nextUp);
    // Carry the character's facing between the two tangent planes in planet space.
    heading.premultiply(transport.setFromUnitVectors(localUp, nextUp)).normalize();
    localUp.copy(nextUp);
    character.position.copy(localUp).multiplyScalar(sampleRadius(localUp) - soleInset);

    route.direction(distanceAlong, travelForward);
    localRight.crossVectors(localUp, travelForward).normalize();
    headingRight.set(1, 0, 0).applyQuaternion(character.quaternion);
    const remaining = Math.max(0, route.length - distanceAlong);
    gait.update(deltaSeconds, distance, remaining, speed / walkingSpeed, localUp, localRight, headingRight);

    if (hasNextDestination && (!speed || remaining < 1e-8)) {
      speed = 0;
      startRoute(planRoute(localUp.clone(), nextDestination));
    } else if (remaining < 1e-8) {
      startRoute(null);
    }
    return true;
  }

  function pause() {
    onMovementStop?.();
    hasNextDestination = false;
    route = null;
    distanceAlong = 0;
    speed = 0;
    settling = false;
    resetGait();
  }

  function restore({ position, orientation, planetRotation }) {
    planet.quaternion.fromArray(planetRotation);
    character.position.fromArray(position);
    character.quaternion.fromArray(orientation);
    localUp.copy(character.position).normalize();
    // A remodel can cover an older saved position. Restore it on the same approach.
    const remodel = rebuilt.find(({site, reach}) => localUp.dot(site.up) > reach);
    if (remodel && !navigation.isWalkable(localUp)) {
      const { approach } = remodel;
      transport.setFromUnitVectors(approach, localUp);
      planet.quaternion.multiply(transport).normalize();
      character.quaternion.premultiply(transport.invert()).normalize();
      character.position.copy(approach).multiplyScalar(sampleRadius(approach) - soleInset);
    } else {
      const deck = workshopDeckHeight(localUp, character.position.length() + soleInset);
      if (deck > 0) character.position.copy(localUp).multiplyScalar(sampleRadius(localUp) - soleInset);
    }
    pause();
  }

  function reset() {
    planet.quaternion.copy(initialPlanetRotation);
    character.position.copy(initialPosition);
    character.quaternion.copy(initialCharacterRotation);
    pause();
  }

  resetGait();
  return { walkTo, update, reset, pause, restore };
}
