import { BackSide, Box3, DoubleSide, FrontSide, Matrix4, Ray, Vector3 } from 'three';

const facesPerBlock = 24;

export function createSurfacePicker(terrain) {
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
  const envelope = new Box3();

  // The terrain and the baked scenery store neighbouring faces together.
  for (let first = 0; first < indices.length; first += facesPerBlock * 3) {
    const end = Math.min(first + facesPerBlock * 3, indices.length);
    const bounds = new Box3();
    for (let index = first; index < end; index++) bounds.expandByPoint(a.fromBufferAttribute(positions, indices[index]));
    blocks.push({ first, end, bounds: bounds.expandByScalar(1e-7) });
    envelope.union(bounds);
  }

  return raycaster => {
    const side = terrain.material.side;
    if ((side !== FrontSide && side !== BackSide && side !== DoubleSide)
      || geometry.drawRange.start !== 0 || geometry.drawRange.count < indices.length) {
      return raycaster.intersectObject(terrain, false)[0];
    }
    ray.copy(raycaster.ray).applyMatrix4(inverse.copy(terrain.matrixWorld).invert());
    if (!ray.intersectsBox(envelope)) return;
    let distance = Infinity;
    let faceIndex;
    for (const { first, end, bounds } of blocks) {
      if (!ray.intersectsBox(bounds)) continue;
      for (let index = first; index < end; index += 3) {
        a.fromBufferAttribute(positions, indices[index]);
        b.fromBufferAttribute(positions, indices[index + 1]);
        c.fromBufferAttribute(positions, indices[index + 2]);
        const surface = side === BackSide
          ? ray.intersectTriangle(c, b, a, true, hit)
          : ray.intersectTriangle(a, b, c, side === FrontSide, hit);
        if (!surface) continue;
        hit.applyMatrix4(terrain.matrixWorld);
        const candidate = raycaster.ray.origin.distanceTo(hit);
        if (candidate >= distance || candidate < raycaster.near || candidate > raycaster.far) continue;
        distance = candidate;
        faceIndex = index / 3;
        closest.copy(hit);
      }
    }
    if (distance < Infinity) return { object: terrain, point: closest.clone(), distance, faceIndex };
  };
}
