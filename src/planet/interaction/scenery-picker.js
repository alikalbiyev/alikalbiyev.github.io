import { Matrix4, Mesh, Ray, Sphere } from 'three';
import { createSurfacePicker } from './terrain-picker.js';

export function createSceneryPicker(planet, objects) {
  const local = new Matrix4();
  const planetInverse = planet.matrixWorld.clone().invert();
  const batches = objects.map(object => {
    if (!object.isInstancedMesh || object.geometry.userData.walkable) return { object };
    const geometry = object.geometry;
    if (object.count === 1) {
      if (!geometry.index || geometry.index.count <= 12000) return { object };
      const surface = new Mesh(geometry, object.material);
      const instance = new Matrix4();
      object.getMatrixAt(0, instance);
      const pick = createSurfacePicker(surface);
      return { object, pickSurface(raycaster) {
        surface.matrixWorld.multiplyMatrices(object.matrixWorld, instance);
        const hit = pick(raycaster);
        if (!hit) return;
        hit.object = object;
        hit.instanceId = 0;
        return hit;
      } };
    }
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const base = new Matrix4().multiplyMatrices(planetInverse, object.matrixWorld);
    const instances = Array.from({ length: object.count }, (_, index) => {
      const matrix = new Matrix4();
      object.getMatrixAt(index, matrix);
      const sphere = geometry.boundingSphere.clone().applyMatrix4(local.multiplyMatrices(base, matrix));
      sphere.radius += 0.000001;
      return { matrix, sphere };
    });
    const bounds = new Sphere().makeEmpty();
    for (const { sphere } of instances) bounds.union(sphere);
    return { object, instances, bounds };
  });
  const ray = new Ray();
  const inverse = new Matrix4();
  const proxy = new Mesh();
  const hits = [];

  function trace(raycaster, visit, ignoreLandmark) {
    ray.copy(raycaster.ray).applyMatrix4(inverse.copy(planet.matrixWorld).invert());
    for (const { object, instances, bounds, pickSurface } of batches) {
      if (!object.layers.test(raycaster.layers)) continue;
      const owners = ignoreLandmark && !object.geometry.userData.walkable ? object.userData.landmarks : null;
      if (!instances) {
        if (object.count === 1 && owners && owners.get(0) === ignoreLandmark) continue;
        if (pickSurface) {
          const hit = pickSurface(raycaster);
          if (hit && visit(hit)) return true;
          continue;
        }
        hits.length = 0;
        object.raycast(raycaster, hits);
        if (hits.some(visit)) return true;
        continue;
      }
      if (!ray.intersectsSphere(bounds)) continue;
      proxy.geometry = object.geometry;
      proxy.material = object.material;
      for (let index = 0; index < instances.length; index++) {
        if (owners && owners.get(index) === ignoreLandmark) continue;
        const { matrix, sphere } = instances[index];
        if (!ray.intersectsSphere(sphere)) continue;
        proxy.matrixWorld.multiplyMatrices(object.matrixWorld, matrix);
        hits.length = 0;
        proxy.raycast(raycaster, hits);
        for (const hit of hits) {
          hit.object = object;
          hit.instanceId = index;
          if (visit(hit)) return true;
        }
      }
    }
    return false;
  }

  function closest(raycaster, limit = Infinity) {
    let closestHit;
    const far = raycaster.far;
    raycaster.far = Math.min(far, limit);
    trace(raycaster, hit => {
      if (!closestHit || hit.distance < closestHit.distance) {
        closestHit = hit;
        raycaster.far = hit.distance;
      }
      return false;
    });
    raycaster.far = far;
    return closestHit;
  }

  return { closest, isOccluded: (raycaster, landmark) => trace(raycaster, () => true, landmark) };
}
