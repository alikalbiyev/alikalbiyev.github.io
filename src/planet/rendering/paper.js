import {
  BoxGeometry, Color, ConeGeometry, CylinderGeometry, DodecahedronGeometry, ExtrudeGeometry,
  Group, InstancedMesh, Matrix4, MeshLambertMaterial, Object3D, Shape,
} from 'three';
import { indexSolidBoxes, pruneBuildingGeometry } from '../buildings/building-geometry.js';
import { brushTexture } from './pigment.js';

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
  const scenicMaterial = new MeshLambertMaterial({ flatShading: true, map: brushTexture() });
  const pose = new Object3D();

  function at(up, right, forward, center, landmarkId, painted = false) {
    const base = new Matrix4().makeBasis(right, up, forward).setPosition(center);
    const defaultFinish = landmarkId && !painted ? material : scenicMaterial;
    return (shape, color, position, scale, rotation = [0, 0, 0], finish = defaultFinish) => {
      pose.position.set(...position);
      pose.scale.set(...scale);
      pose.rotation.set(...rotation);
      pose.updateMatrix();
      if (!parts.has(shape)) parts.set(shape, []);
      parts.get(shape).push({ matrix: new Matrix4().multiplyMatrices(base, pose.matrix), color, landmarkId, finish });
    };
  }

  function build() {
    const group = new Group();
    const landmarks = new Map();
    const tint = new Color();
    const solidBoxes = indexSolidBoxes(parts.get('box') ?? []);
    for (const [shape, instances] of parts) {
      const geometry = typeof shape === 'string' ? geometries[shape] : shape;
      const subsets = new Map([[material, []], [scenicMaterial, []]]);
      for (const part of instances) {
        if (!subsets.has(part.finish)) subsets.set(part.finish, []);
        subsets.get(part.finish).push(part);
      }
      for (const [finish, pieces] of subsets) {
        if (!pieces.length) continue;
        const surface = shape === 'box' ? geometry : pruneBuildingGeometry(geometry, pieces, solidBoxes);
        const mesh = new InstancedMesh(surface, finish, pieces.length);
        if (geometry.userData.walkable && surface !== geometry) {
          // Keep the complete workshop deck for picking, including its original triangle ordering.
          mesh.raycast = function (raycaster, hits) {
            this.geometry = geometry;
            try {
              InstancedMesh.prototype.raycast.call(this, raycaster, hits);
            } finally {
              this.geometry = surface;
            }
          };
        }
        const owners = new Map();
        mesh.userData.landmarks = owners;
        for (const [index, { matrix, color, landmarkId }] of pieces.entries()) {
          mesh.setMatrixAt(index, matrix);
          mesh.setColorAt(index, tint.set(color));
          if (landmarkId) {
            owners.set(index, landmarkId);
            if (!landmarks.has(landmarkId)) landmarks.set(landmarkId, []);
            landmarks.get(landmarkId).push({ mesh, index, color: tint.clone() });
          }
        }
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
    }
    return { group, landmarks };
  }

  return { at, build };
}
