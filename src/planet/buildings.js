import { buildLibrary } from './library.js';
import { buildWorkshop } from './workshop.js';

const cream = '#f6deb0';
const glass = '#6c9a9f';

function window(stamp, x, y, z, width, height, frame = cream) {
  stamp('box', frame, [x, y, z], [width + 0.035, height + 0.034, 0.026]);
  stamp('box', glass, [x, y, z + 0.016], [width, height, 0.014]);
  stamp('box', frame, [x, y, z + 0.026], [0.012, height, 0.012]);
  stamp('box', frame, [x, y, z + 0.026], [width, 0.012, 0.012]);
  stamp('box', frame, [x, y - height / 2 - 0.022, z + 0.014], [width + 0.065, 0.018, 0.050]);
}

function door(stamp, x, z, width, height, color) {
  stamp('box', cream, [x, height / 2 + 0.013, z], [width + 0.043, height + 0.026, 0.035]);
  stamp('box', color, [x, height / 2, z + 0.020], [width, height, 0.017]);
  stamp('box', '#e6b575', [x + width * 0.31, height * 0.49, z + 0.032], [0.022, 0.028, 0.020]);
  stamp('box', '#b3a18a', [x, 0.013, z + 0.055], [width + 0.09, 0.034, 0.127]);
}

function cottage(stamp) {
  const wall = '#e8be79';
  stamp('box', '#b79a73', [0, 0.011, 0], [0.69, 0.14, 0.55]);
  stamp('box', wall, [0, 0.32, 0], [0.66, 0.55, 0.52]);
  stamp('gable', wall, [0, 0.58, 0], [0.66, 0.275, 0.52]);
  for (const side of [-1, 1]) {
    const angle = -side * 0.695;
    stamp('box', '#b3543d', [side * 0.185, 0.711, 0], [0.49, 0.045, 0.66], [0, 0, angle]);
    stamp('box', '#e18059', [side * 0.185, 0.727, 0.326], [0.48, 0.018, 0.018], [0, 0, angle]);
    for (const x of [0.095, 0.19, 0.285]) {
      stamp('box', '#c06347', [side * x, 0.866 - x * 0.83, 0], [0.012, 0.011, 0.63], [0, 0, angle]);
    }
  }
  stamp('box', '#a45b46', [-0.19, 0.814, -0.092], [0.115, 0.207, 0.121]);
  stamp('box', '#d7aa81', [-0.19, 0.925, -0.092], [0.15, 0.026, 0.15]);
  door(stamp, -0.115, 0.261, 0.188, 0.475, '#6a8672');
  window(stamp, 0.158, 0.345, 0.264, 0.15, 0.15);
  stamp('disk', cream, [0, 0.687, 0.268], [0.097, 0.025, 0.097], [Math.PI / 2, 0, 0]);
  stamp('disk', glass, [0, 0.687, 0.286], [0.07, 0.016, 0.07], [Math.PI / 2, 0, 0]);
}

function postOffice(stamp) {
  stamp('box', '#b29680', [0, 0.012, 0], [0.51, 0.14, 0.43]);
  stamp('box', '#dcad97', [0, 0.295, 0], [0.48, 0.49, 0.39]);
  stamp('box', '#9a574e', [0, 0.552, 0], [0.58, 0.070, 0.49]);
  stamp('box', '#bd765e', [0, 0.6, -0.012], [0.49, 0.045, 0.39]);
  stamp('box', '#9a574e', [0, 0.637, -0.012], [0.42, 0.03, 0.33]);
  door(stamp, -0.094, 0.196, 0.151, 0.409, '#8e665a');
  window(stamp, 0.127, 0.308, 0.2, 0.112, 0.127);
  stamp('box', '#ad6553', [0.022, 0.443, 0.261], [0.422, 0.030, 0.16], [0.12, 0, 0]);
  stamp('box', '#f1dcad', [0, 0.52, 0.218], [0.13, 0.059, 0.017]);
  for (const side of [-1, 1]) {
    stamp('box', '#ba7e67', [side * 0.029, 0.522, 0.231], [0.064, 0.006, 0.009], [0, 0, side * 0.37]);
  }
}

const designs = { cottage, workshop: buildWorkshop, library: buildLibrary, 'post office': postOffice };

export function buildLandmark(batch, landmark, radius) {
  const { id, design, up, right, forward } = landmark;
  const painted = design === 'library' || design === 'workshop';
  designs[design](batch.at(up, right, forward, up.clone().multiplyScalar(radius), id, painted));
}
