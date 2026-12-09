import { MathUtils, Quaternion, Vector3 } from 'three';

const focus = new Vector3(0, 0.55, Math.sqrt(1 - 0.55 ** 2));
const focusTolerance = 0.00025;
const followRate = 12;
const maxFollowRate = 1.2;
const maxTwistPerRadianWalked = 1.4;

export function createGlobeTracking(planet, character) {
  const origin = character.position.clone().normalize();
  const initialUp = origin.clone().applyQuaternion(planet.quaternion);
  const reference = new Quaternion().setFromUnitVectors(initialUp, focus).multiply(planet.quaternion);
  const previous = origin.clone();
  const localUp = new Vector3();
  const visibleUp = new Vector3();
  const swing = new Quaternion();
  const correction = new Quaternion();
  const target = new Quaternion();
  const twist = new Quaternion();
  const inverse = new Quaternion();

  function sync() {
    previous.copy(character.position).normalize();
  }

  function update(delta) {
    localUp.copy(character.position).normalize();
    const walked = previous.angleTo(localUp);
    previous.copy(localUp);

    visibleUp.copy(localUp).applyQuaternion(planet.quaternion);
    const focusError = visibleUp.angleTo(focus);
    const following = focusError > focusTolerance;
    if (following) {
      swing.setFromUnitVectors(visibleUp, focus);
      const follow = Math.min(1 - Math.exp(-followRate * delta), maxFollowRate * delta / focusError);
      correction.identity().slerp(swing, follow);
      planet.quaternion.premultiply(correction).normalize();
      visibleUp.applyQuaternion(correction);
    }

    // The spawn-based frame gives each location a repeatable orientation. Near its antipode,
    // carry the current roll through the singularity and ease back toward the reference while walking.
    const weight = MathUtils.smoothstep(localUp.dot(origin), -0.96, -0.78);
    if (walked > 1e-7 && weight > 0) {
      target.copy(reference).multiply(swing.setFromUnitVectors(localUp, origin));
      target.premultiply(swing.setFromUnitVectors(focus, visibleUp));
      twist.copy(target).multiply(inverse.copy(planet.quaternion).invert());
      const axial = twist.x * visibleUp.x + twist.y * visibleUp.y + twist.z * visibleUp.z;
      const angle = 2 * Math.atan2(twist.w < 0 ? -axial : axial, Math.abs(twist.w));
      const limit = walked * maxTwistPerRadianWalked;
      const adjustment = MathUtils.clamp(angle, -limit, limit) * weight;
      planet.quaternion.premultiply(correction.setFromAxisAngle(visibleUp, adjustment)).normalize();
    }

    return following;
  }

  return { sync, update };
}
