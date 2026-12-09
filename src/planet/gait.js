import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { soleInset } from './character.js';
import { planetRadius } from './terrain.js';

export const strideLength = 0.44;
const reach = strideLength / 4;
const down = new Vector3(0, -1, 0);
const stepLift = 0.045;

export function createGait(character, sampleRadius) {
  const legs = ['leftLeg', 'rightLeg'].map((name) => {
    const leg = character.getObjectByName(name);
    return { leg, trousers: leg.getObjectByName('trousers'), boot: leg.getObjectByName('boot') };
  });
  const inverseCharacter = new Quaternion();
  const inverseLeg = new Quaternion();
  const bootHeading = new Quaternion();
  const bootBasis = new Matrix4();
  const footUp = new Vector3();
  const sole = new Vector3();
  const shin = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();

  function pose(distance, weight, up, travelRight) {
    inverseCharacter.copy(character.quaternion).invert();

    for (const [index, { leg, trousers, boot }] of legs.entries()) {
      const phase = (distance / strideLength + index * 0.5) % 1;
      const swing = Math.max(0, phase * 2 - 1);
      // A planted boot travels backward by exactly the arc covered by the globe.
      const offset = phase < 0.5 ? reach - phase * strideLength
        : MathUtils.lerp(-reach, reach, MathUtils.smoothstep(swing, 0, 1));
      const lift = stepLift * Math.pow(Math.sin(swing * Math.PI), 2) * weight;
      footUp.copy(up).applyAxisAngle(travelRight, offset * weight / planetRadius)
        .addScaledVector(travelRight, leg.position.x / planetRadius).normalize();

      sole.copy(footUp).multiplyScalar(sampleRadius(footUp) - soleInset + lift)
        .sub(character.position).applyQuaternion(inverseCharacter);
      footUp.applyQuaternion(inverseCharacter);

      // Aim the rigid trouser block at the ankle and keep the boot flat against the terrain.
      shin.copy(sole).addScaledVector(footUp, 0.055).sub(leg.position);
      const length = shin.length();
      leg.quaternion.setFromUnitVectors(down, shin.normalize());
      trousers.scale.y = length + 0.008;
      trousers.position.y = -length / 2 + 0.003;

      inverseLeg.copy(leg.quaternion).invert();
      boot.position.copy(sole).sub(leg.position).applyQuaternion(inverseLeg);
      forward.set(0, 0, 1).projectOnPlane(footUp).normalize();
      right.crossVectors(footUp, forward);
      bootHeading.setFromRotationMatrix(bootBasis.makeBasis(right, footUp, forward));
      boot.quaternion.multiplyQuaternions(inverseLeg, bootHeading);
    }
  }

  function reset() {
    for (const { leg, trousers, boot } of legs) {
      leg.quaternion.identity();
      trousers.scale.y = 0.129;
      trousers.position.y = -0.061;
      boot.position.set(0, -leg.position.y, 0);
      boot.quaternion.identity();
    }
  }

  return { pose, reset };
}
