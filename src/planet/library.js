import { CanvasTexture, ExtrudeGeometry, MeshLambertMaterial, PlaneGeometry, Shape, SRGBColorSpace } from 'three';
import { omitFlatCap } from './building-geometry.js';

export const libraryEnvelope = {
  width: 1.04, depth: 0.87, height: 1.11,
  entrance: { halfWidth: 0.34, near: 0.44, far: 0.83, depth: 0.365, height: 0.34 },
};

const cream = '#e9d3ad';
const limestone = '#f0dfbf';
const sandstone = '#baa488';
const timber = '#785139';
const oak = '#b08055';
const green = '#38584a';
const darkGreen = '#293d33';
const glass = '#70918a';
const leaf = '#708757';

function paperCut(points) {
  const outline = new Shape();
  outline.moveTo(...points[0]);
  for (const point of points.slice(1)) outline.lineTo(...point);
  outline.closePath();
  return new ExtrudeGeometry(outline, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
}

// One cutout serves the window recesses, timber frames, glazing and entrance arch.
const archTop = Array.from({ length: 13 }, (_, index) => {
  const theta = index * Math.PI / 12;
  return [0.5 * Math.cos(theta), 0.68 + 0.32 * Math.sin(theta)];
});
// The walls and deeper layers of trim enclose the back of every arch.
const arch = omitFlatCap(paperCut([[-0.5, 0], [0.5, 0], ...archTop]), 2, -0.5);
const gable = paperCut([[-0.38, 0.57], [0.38, 0.57], [0.35, 0.66], [0, 1.044], [-0.35, 0.66]]);
const pediment = paperCut([[-0.5, 0], [0.5, 0], [0, 1]]);
const signFace = new PlaneGeometry();

function facade(stamp, x, z, heading) {
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  return (shape, color, [side, y, outward], scale, [rx, ry, rz] = [0, 0, 0]) => {
    stamp(shape, color, [x + side * cos + outward * sin, y, z - side * sin + outward * cos],
      scale, [rx, ry + heading, rz]);
  };
}

function band(stamp, [x0, y0], [x1, y1], z, length, thickness, color) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  stamp('box', color, [(x0 + x1) / 2, (y0 + y1) / 2, z], [Math.hypot(dx, dy), thickness, length],
    [0, 0, Math.atan2(dy, dx)]);
}

function window(stamp, x, y, z, w, h, panes = 2) {
  stamp(arch, limestone, [x, y - 0.012, z], [w + 0.034, h + 0.032, 0.020]);
  stamp(arch, timber, [x, y, z + 0.013], [w, h, 0.015]);
  stamp(arch, glass, [x, y + 0.015, z + 0.023], [w - 0.021, h - 0.029, 0.012]);
  for (let index = 1; index < panes; index++) {
    const stile = x + (index / panes - 0.5) * (w - 0.02);
    stamp('box', oak, [stile, y + h * 0.47, z + 0.031], [0.009, h * 0.81, 0.012]);
  }
  stamp('box', oak, [x, y + h * 0.60, z + 0.032], [w - 0.015, 0.010, 0.012]);
  stamp('box', sandstone, [x, y - 0.015, z + 0.022], [w + 0.048, 0.022, 0.057]);
  stamp('box', limestone, [x, y + h + 0.008, z + 0.013], [0.024, 0.025, 0.023]);
}

function flowerBox(stamp, x, y, z, width) {
  stamp('box', timber, [x, y, z], [width, 0.042, 0.054]);
  stamp('box', oak, [x, y + 0.019, z], [width + 0.013, 0.012, 0.060]);
  for (const [index, tint] of ['#b97161', '#e3b379', '#e1ad9e'].entries()) {
    const side = x + (index - 1) * width * 0.29;
    stamp('stone', leaf, [side, y + 0.030, z], [0.038, 0.026, 0.030], [0, index, 0]);
    stamp('stone', tint, [side - 0.004, y + 0.047 + (index % 2) * 0.005, z + 0.004], [0.021, 0.018, 0.021]);
  }
}

function roof(stamp) {
  const eave = [0.467, 0.603];
  const flare = [0.351, 0.665];
  const ridge = [0, 1.067];
  const tilePaint = ['#3e5e4e', '#476b54', '#52715b', '#3b604e'];

  for (const side of [-1, 1]) {
    const a = [eave[0] * side, eave[1]];
    const b = [flare[0] * side, flare[1]];
    band(stamp, a, b, 0, 0.756, 0.038, green);
    band(stamp, b, ridge, 0, 0.756, 0.040, green);
    const intervals = [0, 0.25, 0.5, 0.75, 1];
    for (let row = 0; row < intervals.length - 1; row++) {
      const start = intervals[row];
      const end = intervals[row + 1];
      const slopePoint = t => [b[0] * (1 - t), b[1] + (ridge[1] - b[1]) * t + 0.024];
      for (let tile = 0; tile < 5; tile++) {
        band(stamp, slopePoint(start - 0.012), slopePoint(end), -0.287 + tile * 0.144, 0.139, 0.013,
          tilePaint[(row * 3 + tile * 5 + (side + 1)) % tilePaint.length]);
      }
    }
    for (const edge of [-0.371, 0.371]) {
      band(stamp, a, b, edge, 0.031, 0.042, darkGreen);
      band(stamp, b, ridge, edge, 0.031, 0.042, darkGreen);
      band(stamp, [a[0], a[1] - 0.014], [b[0], b[1] - 0.016], edge + Math.sign(edge) * 0.012,
        0.021, 0.013, oak);
    }
    stamp('box', darkGreen, [side * 0.459, 0.600, 0], [0.024, 0.032, 0.747]);
  }
  stamp('box', darkGreen, [0, 1.082, 0], [0.041, 0.022, 0.776]);
  for (const end of [-0.364, 0.364]) {
    stamp('stone', '#b48957', [0, 1.096, end], [0.043, 0.025, 0.045], [0, 0.22, 0]);
  }
}

function lettering() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ink = canvas.getContext('2d');
  ink.font = 'bold 40px Georgia, serif';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.fillStyle = '#f9e8bc';
  ink.fillText('Library', 128, 33, 216);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new MeshLambertMaterial({ map, alphaTest: 0.09 });
}

function entrance(stamp) {
  const z = 0.345;
  stamp('box', limestone, [0, 0.321, 0.317], [0.307, 0.465, 0.063]);
  stamp(arch, sandstone, [0, 0.100, z], [0.252, 0.436, 0.026]);
  stamp(arch, '#583d2b', [0, 0.111, z + 0.015], [0.216, 0.411, 0.018]);
  stamp(arch, '#9a633e', [0, 0.125, z + 0.024], [0.187, 0.379, 0.017]);
  for (const side of [-1, 1]) {
    const x = side * 0.046;
    stamp('box', '#71472f', [x, 0.210, z + 0.035], [0.073, 0.124, 0.012]);
    stamp('box', oak, [x, 0.211, z + 0.043], [0.053, 0.099, 0.007]);
    stamp('box', '#566d5d', [x, 0.369, z + 0.035], [0.060, 0.116, 0.012]);
    stamp('box', oak, [x, 0.369, z + 0.043], [0.009, 0.116, 0.009]);
    stamp('stone', '#d2ad70', [side * 0.021, 0.301, z + 0.052], [0.018, 0.023, 0.019]);
    stamp('box', sandstone, [side * 0.149, 0.316, z + 0.003], [0.035, 0.424, 0.040]);
    stamp('box', limestone, [side * 0.149, 0.501, z + 0.005], [0.044, 0.026, 0.057]);
  }
  stamp('box', '#5a3c2a', [0, 0.294, z + 0.043], [0.008, 0.332, 0.011]);
  stamp('box', oak, [0, 0.290, z + 0.044], [0.181, 0.019, 0.011]);
  stamp('box', oak, [0, 0.416, z + 0.043], [0.180, 0.014, 0.011]);
  stamp('box', limestone, [0, 0.529, z + 0.014], [0.035, 0.030, 0.033]);
  stamp('box', sandstone, [0, 0.026, 0.377], [0.312, 0.147, 0.103]);
  stamp('box', limestone, [0, 0.104, 0.380], [0.310, 0.024, 0.091]);
  stamp('box', '#ccbaa0', [0, 0.062, 0.405], [0.335, 0.033, 0.060]);
  stamp('box', sandstone, [0, 0.019, 0.414], [0.355, 0.047, 0.041]);

  stamp(pediment, limestone, [0, 0.599, 0.340], [0.420, 0.143, 0.104]);
  band(stamp, [-0.234, 0.597], [0, 0.750], 0.351, 0.151, 0.032, green);
  band(stamp, [0, 0.750], [0.234, 0.597], 0.351, 0.151, 0.032, green);
  stamp('box', timber, [0, 0.603, 0.405], [0.459, 0.019, 0.031]);
  stamp('box', oak, [0, 0.633, 0.410], [0.253, 0.056, 0.035]);
  stamp('box', darkGreen, [0, 0.633, 0.428], [0.231, 0.043, 0.008]);
  stamp(signFace, '#ffffff', [0, 0.633, 0.433], [0.218, 0.042, 1], [0, 0, 0], lettering());
}

function readingBench(stamp) {
  stamp('box', timber, [0.095, 0.143, 0.063], [0.204, 0.025, 0.085]);
  stamp('box', oak, [0.095, 0.186, 0.039], [0.204, 0.043, 0.024]);
  for (const x of [-0.050, 0.050]) {
    stamp('box', timber, [0.095 + x * 1.5, 0.044, 0.072], [0.026, 0.125, 0.052]);
  }
  stamp('box', '#9e684d', [0.117, 0.164, 0.068], [0.063, 0.018, 0.043], [0, 0.23, 0]);
  stamp('box', '#e3cda4', [0.117, 0.173, 0.068], [0.055, 0.009, 0.036], [0, 0.23, 0]);
  stamp('box', '#627a63', [0.123, 0.181, 0.060], [0.053, 0.012, 0.034], [0, -0.17, 0]);
  stamp('box', '#c89865', [0.034, 0.166, 0.066], [0.047, 0.016, 0.033], [0, -0.31, 0]);
}

export function buildLibrary(stamp) {
  stamp('box', sandstone, [0, -0.027, 0], [0.814, 0.208, 0.636]);
  stamp('box', cream, [0, 0.341, 0], [0.768, 0.536, 0.586]);
  stamp(gable, cream, [0, 0, 0], [1, 1, 0.586]);
  stamp('box', limestone, [0, 0.107, 0], [0.822, 0.034, 0.638]);
  stamp('box', sandstone, [0, 0.579, 0], [0.799, 0.034, 0.609]);
  stamp('box', limestone, [0, 0.601, 0], [0.813, 0.019, 0.628]);
  for (const x of [-0.368, 0.368]) for (const z of [-0.277, 0.277]) {
    stamp('box', sandstone, [x, 0.337, z], [0.056, 0.452, 0.052]);
    for (let row = 0; row < 4; row++) {
      stamp('box', row % 2 ? '#dac4a0' : limestone, [x, 0.16 + row * 0.115, z], [0.070, 0.044, 0.069]);
    }
  }
  roof(stamp);
  entrance(stamp);

  for (const x of [-0.260, 0.260]) {
    window(stamp, x, 0.193, 0.293, 0.119, 0.292);
    flowerBox(stamp, x, 0.158, 0.317, 0.135);
  }
  const roseRotation = [Math.PI / 2, 0, 0];
  stamp('disk', oak, [0, 0.840, 0.298], [0.127, 0.022, 0.127], roseRotation);
  stamp('disk', glass, [0, 0.840, 0.313], [0.092, 0.016, 0.092], roseRotation);
  for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
    stamp('box', timber, [0, 0.840, 0.323], [0.009, 0.087, 0.010], [0, 0, angle]);
  }
  for (const side of [-1, 1]) {
    band(stamp, [side * 0.305, 0.647], [side * 0.080, 0.799], 0.302, 0.023, 0.021, timber);
  }

  const left = facade(stamp, -0.384, 0, -Math.PI / 2);
  left('box', cream, [-0.018, 0.321, 0.038], [0.304, 0.419, 0.077]);
  left('box', sandstone, [-0.018, 0.092, 0.034], [0.329, 0.177, 0.088]);
  left('box', oak, [-0.018, 0.535, 0.042], [0.336, 0.034, 0.091]);
  left('box', green, [-0.018, 0.558, 0.047], [0.348, 0.025, 0.102]);
  window(left, -0.018, 0.176, 0.077, 0.214, 0.287, 3);
  flowerBox(left, -0.019, 0.158, 0.100, 0.204);

  const right = facade(stamp, 0.384, 0, Math.PI / 2);
  window(right, -0.129, 0.181, 0, 0.152, 0.326);
  window(right, 0.145, 0.262, 0, 0.116, 0.234);
  right('box', limestone, [0.026, 0.334, 0.006], [0.034, 0.424, 0.033]);
  right('box', sandstone, [0.026, 0.526, 0.012], [0.049, 0.030, 0.048]);
  readingBench(right);

  const rear = facade(stamp, 0, -0.293, Math.PI);
  window(rear, -0.091, 0.177, 0, 0.290, 0.359, 3);
  rear('box', oak, [-0.074, 0.69, 0.011], [0.255, 0.024, 0.028]);
  rear(arch, timber, [-0.074, 0.737, 0.006], [0.112, 0.137, 0.022]);
  for (const y of [0.752, 0.773, 0.794, 0.815]) {
    rear('box', oak, [-0.074, y, 0.022], [0.084, 0.009, 0.015]);
  }
  rear('box', '#b49676', [0.225, 0.493, 0.020], [0.123, 0.868, 0.145]);
  for (const [index, y] of [0.26, 0.44, 0.625, 0.797, 0.892].entries()) {
    rear('box', index % 2 ? '#a58062' : '#cfb393', [0.225, y, 0.091], [0.124, 0.009, 0.012]);
    rear('box', '#a9805e', [0.287, y + 0.026, 0.020], [0.012, 0.015, 0.119]);
  }
  rear('box', sandstone, [0.225, 0.929, 0.020], [0.152, 0.034, 0.166]);
  rear('box', '#9c7155', [0.225, 0.955, 0.020], [0.135, 0.025, 0.146]);
}
