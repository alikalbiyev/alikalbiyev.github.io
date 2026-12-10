import { Box3, FrontSide, Matrix4, Ray, Vector3 } from 'three';

const facesPerBlock = 24;

export function createTerrainPicker(terrain) {
  const geometry = terrain.geometry;
  const positions = geometry.getAttribute('position');
  const indices = geometry.getIndex().array;
  const blocks = [];
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const inverse = new Matrix4();
  const ray = new Ray();
  const hit = new Vector3();
  const closest = new Vector3();

  // The sphere already stores neighbouring faces together in its index buffer.
  for (let first = 0; first < indices.length; first += facesPerBlock * 3) {
    const end = Math.min(first + facesPerBlock * 3, indices.length);
    const bounds = new Box3();
    for (let index = first; index < end; index++) bounds.expandByPoint(a.fromBufferAttribute(positions, indices[index]));
    blocks.push({ first, end, bounds: bounds.expandByScalar(1e-7) });
  }

  return raycaster => {
    if (terrain.material.side !== FrontSide || geometry.drawRange.start !== 0 || geometry.drawRange.count < indices.length) {
      return raycaster.intersectObject(terrain, false)[0];
    }
    ray.copy(raycaster.ray).applyMatrix4(inverse.copy(terrain.matrixWorld).invert());
    let distance = Infinity;
    for (const { first, end, bounds } of blocks) {
      if (!ray.intersectsBox(bounds)) continue;
      for (let index = first; index < end; index += 3) {
        a.fromBufferAttribute(positions, indices[index]);
        b.fromBufferAttribute(positions, indices[index + 1]);
        c.fromBufferAttribute(positions, indices[index + 2]);
        if (!ray.intersectTriangle(a, b, c, true, hit)) continue;
        hit.applyMatrix4(terrain.matrixWorld);
        const candidate = raycaster.ray.origin.distanceTo(hit);
        if (candidate >= distance || candidate < raycaster.near || candidate > raycaster.far) continue;
        distance = candidate;
        closest.copy(hit);
      }
    }
    if (distance < Infinity) return { object: terrain, point: closest.clone(), distance };
  };
}
