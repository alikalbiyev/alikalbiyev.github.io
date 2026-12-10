import { buildLibrary } from './library.js';
import { buildPavilion } from './pavilion.js';
import { buildPostbox } from './postbox.js';
import { buildWorkshop } from './workshop.js';

const designs = { pavilion: buildPavilion, workshop: buildWorkshop, library: buildLibrary, postbox: buildPostbox };

export function buildLandmark(batch, landmark, radius) {
  const { id, design, up, right, forward } = landmark;
  designs[design](batch.at(up, right, forward, up.clone().multiplyScalar(radius), id, true));
}
