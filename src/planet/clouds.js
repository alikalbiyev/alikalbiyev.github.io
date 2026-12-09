import { ExtrudeGeometry, Mesh, MeshLambertMaterial, Shape } from 'three';

const cloudPlacements = [
  { x: -0.36, y: 0.26, scale: 0.88, tilt: 0.12 },
  { x: 0.34, y: 0.33, scale: 0.72, tilt: -0.11 },
  { x: 0.35, y: -0.29, scale: 0.78, tilt: 0.1 },
];

export function createPaperClouds() {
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
  const materials = [
    new MeshLambertMaterial({ color: '#fff5df' }),
    new MeshLambertMaterial({ color: '#c8b697' }),
  ];

  return cloudPlacements.map(({ x, y, scale, tilt }) => {
    const mesh = new Mesh(geometry, materials);
    mesh.scale.setScalar(scale);
    mesh.rotation.set(-0.28, 0.24, tilt);
    return { mesh, x, y };
  });
}
