import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry,
  Group, InstancedMesh, Matrix4, MeshLambertMaterial, Object3D, Shape,
} from 'three';

function prism(points) {
  const outline = new Shape();
  outline.moveTo(...points[0]);
  for (const point of points.slice(1)) outline.lineTo(...point);
  outline.closePath();
  return new ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
}

export function createPaperBatch() {
  const geometries = {
    box: new BoxGeometry(),
    gable: prism([[-0.5, 0], [0.5, 0], [0, 1]]),
    wedge: prism([[-0.5, 0], [0.5, 0], [-0.5, 1]]),
    hip: new CylinderGeometry(0.34, Math.SQRT1_2, 1, 4, 1, false, Math.PI / 4),
    cone: new ConeGeometry(0.5, 1, 5),
    stone: new DodecahedronGeometry(0.5),
    disk: new CylinderGeometry(0.5, 0.5, 1, 10),
  };
  const parts = new Map();
  const material = new MeshLambertMaterial({ flatShading: true });
  const pose = new Object3D();

  function at(up, right, forward, center) {
    const base = new Matrix4().makeBasis(right, up, forward).setPosition(center);
    return (shape, color, position, scale, rotation = [0, 0, 0]) => {
      pose.position.set(...position);
      pose.scale.set(...scale);
      pose.rotation.set(...rotation);
      pose.updateMatrix();
      if (!parts.has(shape)) parts.set(shape, []);
      parts.get(shape).push({ matrix: new Matrix4().multiplyMatrices(base, pose.matrix), color });
    };
  }

  function build() {
    const group = new Group();
    const tint = new Color();
    for (const [shape, instances] of parts) {
      const mesh = new InstancedMesh(geometries[shape], material, instances.length);
      for (const [index, { matrix, color }] of instances.entries()) {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, tint.set(color));
      }
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
    return group;
  }

  return { at, build };
}
