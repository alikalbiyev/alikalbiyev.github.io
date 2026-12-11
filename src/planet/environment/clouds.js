import { Box3, Color, ExtrudeGeometry, Float32BufferAttribute, MathUtils, Mesh, MeshLambertMaterial, Shape } from 'three';
import { brushTexture, paintWash } from '../rendering/pigment.js';

const cloudPlacements = [
  { x: -0.36, y: 0.26, skyY: 0.30, scale: 0.88, tilt: 0.12 },
  { x: 0.34, y: 0.33, skyY: 0.36, scale: 0.72, tilt: -0.11 },
  { x: 0.35, y: -0.29, skyY: 0.08, scale: 0.78, tilt: 0.1 },
];

export function createPaperClouds(backdropZ) {
  const outline = new Shape();
  outline.moveTo(-0.68, -0.06);
  outline.lineTo(-0.59, 0.06);
  outline.lineTo(-0.43, 0.09);
  outline.lineTo(-0.36, 0.24);
  outline.lineTo(-0.22, 0.31);
  outline.lineTo(-0.07, 0.28);
  outline.lineTo(0.05, 0.43);
  outline.lineTo(0.24, 0.42);
  outline.lineTo(0.37, 0.32);
  outline.lineTo(0.43, 0.17);
  outline.lineTo(0.58, 0.16);
  outline.lineTo(0.71, 0.04);
  outline.lineTo(0.67, -0.08);
  outline.lineTo(0.42, -0.14);
  outline.lineTo(-0.47, -0.14);
  outline.closePath();

  const geometry = new ExtrudeGeometry(outline, { depth: 0.07, bevelEnabled: false });
  geometry.translate(0, -0.12, -0.035);
  const positions = geometry.getAttribute('position');
  const colors = new Float32Array(positions.count * 3);
  const dim = new Color('#d8e0d7');
  const light = new Color('#fff6e1');
  const tint = new Color();
  for (let index = 0; index < positions.count; index++) {
    const x = positions.getX(index);
    const y = positions.getY(index);
    const softEdge = MathUtils.smoothstep(y + paintWash(x * 3.4, y * 4.2, 1.8) * 0.14, -0.23, 0.27);
    tint.copy(dim).lerp(light, 0.20 + softEdge * 0.80).toArray(colors, index * 3);
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));

  const materials = [
    new MeshLambertMaterial({ map: brushTexture(), vertexColors: true }),
    new MeshLambertMaterial({ color: '#c5b69c', map: brushTexture(), vertexColors: true }),
  ];

  const bounds = new Box3();
  return cloudPlacements.map(({ x, y, skyY, scale, tilt }) => {
    const mesh = new Mesh(geometry, materials);
    mesh.scale.setScalar(scale);
    mesh.rotation.set(-0.28, 0.24, tilt);
    mesh.position.z = backdropZ - bounds.setFromObject(mesh, true).max.z;
    return { mesh, x, y, skyY };
  });
}
