import { Matrix4, Quaternion, Vector3 } from 'three';

function innerRadius(geometry) {
  const vertices = geometry.getAttribute('position');
  const faces = geometry.getIndex().array;
  const origin = new Vector3();
  const side = new Vector3();
  const end = new Vector3();
  let radius = Infinity;
  for (let i = 0; i < faces.length; i += 3) {
    origin.fromBufferAttribute(vertices, faces[i]);
    side.fromBufferAttribute(vertices, faces[i + 1]).sub(origin);
    end.fromBufferAttribute(vertices, faces[i + 2]).sub(origin);
    radius = Math.min(radius, Math.abs(side.cross(end).normalize().dot(origin)));
  }
  return radius - 0.002;
}

export function createGlobeVisibility(planet, objects) {
  const radius = innerRadius(planet.geometry);
  const local = new Matrix4();
  const inverseWorld = planet.matrixWorld.clone().invert();
  const bounds = [];
  for (const object of objects) {
    if (!object.visible) continue;
    const source = object.isInstancedMesh ? object : object.geometry;
    if (!source.boundingSphere) source.computeBoundingSphere();
    const sphere = source.boundingSphere.clone().applyMatrix4(local.multiplyMatrices(inverseWorld, object.matrixWorld));
    if (sphere.radius < radius) bounds.push({ object, sphere });
  }

  const shownFrom = new Vector3();
  const lastDirection = new Vector3();
  const inverseRotation = new Quaternion();
  return camera => {
    shownFrom.set(0, 0, -1).applyQuaternion(camera.quaternion)
      .applyQuaternion(inverseRotation.copy(planet.quaternion).invert());
    if (shownFrom.equals(lastDirection)) return;
    lastDirection.copy(shownFrom);
    for (const { object, sphere } of bounds) {
      const depth = sphere.center.dot(shownFrom);
      const silhouette = radius - sphere.radius;
      // Every ray through this bound also crosses the solid interior in front of it.
      const hidden = camera.isOrthographicCamera && depth > sphere.radius
        && sphere.center.lengthSq() - depth * depth < silhouette * silhouette;
      object.visible = !hidden;
    }
  };
}
