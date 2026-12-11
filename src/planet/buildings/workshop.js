import {
  BoxGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, LatheGeometry, MeshLambertMaterial,
  Shape, TorusGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { brushTexture } from '../rendering/pigment.js';
import { dockPoint, dockRuns, workshopSite } from './workshop-site.js';

const honey = '#c89057';
const paleWood = '#dfaf77';
const beam = '#97663e';
const cutEdge = '#e2b47b';
const slate = '#4d647b';
const stone = '#566b7b';
const shadow = '#4e392d';
const blueGlass = '#477aa1';
const tilePaint = ['#67849c', '#6888a2', '#607c93', '#718da4', '#64829b', '#5d7a94'];
const dormerPaint = ['#537eb0', '#5b83b3', '#5477a7', '#6a90ba'];
const boardPaint = ['#bd8952', '#c9985e', '#d6a46c', '#d0a16a', '#c2915c'];

function cut(points, bevel = 0) {
  const shape = new Shape();
  shape.moveTo(...points[0]);
  for (const point of points.slice(1)) shape.lineTo(...point);
  shape.closePath();
  return new ExtrudeGeometry(shape, {
    depth: 1, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
  }).translate(0, 0, -0.5);
}

const tile = cut([
  [-0.5, -0.40], [-0.39, -0.5], [0.40, -0.5], [0.5, -0.39],
  [0.5, 0.38], [0.39, 0.5], [-0.40, 0.5], [-0.5, 0.39],
], 0.045).rotateX(-Math.PI / 2);
const arch = cut([[-0.5, 0], [0.5, 0], ...Array.from({ length: 11 }, (_, i) => {
  const a = Math.PI * i / 10;
  return [0.5 * Math.cos(a), 0.65 + 0.35 * Math.sin(a)];
})]);
const hoop = new TorusGeometry(0.5, 0.11, 5, 12);
const barrel = new LatheGeometry([
  [0, 0], [0.40, 0], [0.46, 0.15], [0.5, 0.49], [0.465, 0.85], [0.414, 1], [0, 1],
].map(p => new Vector2(...p)), 12);
const bucket = new LatheGeometry([
  [0, 0], [0.40, 0], [0.5, 1], [0.40, 1], [0.31, 0.13], [0, 0.13],
].map(p => new Vector2(...p)), 12);
const slope = [[0.531, 0.29], [0.476, 0.382], [0.361, 0.615], [0.247, 0.842], [0.123, 1.107], [0, 1.351]];
const gable = cut([
  [-0.451, 0.449], [0.451, 0.449], ...slope.slice(2),
  ...slope.slice(2, -1).reverse().map(([x, y]) => [-x, y]),
]);

function gableHalfWidth(y) {
  const upper = slope.findIndex(([, height]) => height > y);
  const [x0, y0] = slope[upper - 1];
  const [x1, y1] = slope[upper];
  return x0 + (x1 - x0) * ((y - y0) / (y1 - y0)) - 0.022;
}

const gableBoards = [0.457, 0.551, 0.657, 0.769, 0.886, 1.003, 1.114, 1.238, 1.323]
  .slice(1).map((top, i, ends) => {
    const bottom = ends[i - 1] ?? 0.457;
    const low = gableHalfWidth(bottom);
    const high = gableHalfWidth(top - 0.003);
    return cut([[-low, bottom], [low, bottom], [high, top - 0.003], [-high, top - 0.003]]);
  });

function face(stamp, x, z, yaw) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  return (shape, tint, [side, y, forward], scale, [rx, ry, rz] = [0, 0, 0]) =>
    stamp(shape, tint, [x + side * cos + forward * sin, y, z - side * sin + forward * cos], scale, [rx, ry + yaw, rz]);
}

function beamBetween(stamp, a, b, z, depth, thickness, color = beam, shape = 'box') {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  stamp(shape, color, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z], [Math.hypot(dx, dy), thickness, depth],
    [0, 0, Math.atan2(dy, dx)]);
}

function roof(stamp, profile, length, colors, rows, courses) {
  const samples = profile.map((point, i) => i ? Math.hypot(point[0] - profile[i - 1][0], point[1] - profile[i - 1][1]) : 0);
  const span = samples.reduce((value, length) => value + length, 0);
  const step = span / rows;
  function at(distance, side) {
    let end = 1;
    while (end < profile.length - 1 && distance > samples[end]) distance -= samples[end++];
    const [x0, y0] = profile[end - 1];
    const [x1, y1] = profile[end];
    const fraction = distance / samples[end];
    return [(x0 + (x1 - x0) * fraction) * side, y0 + (y1 - y0) * fraction];
  }
  for (const side of [-1, 1]) {
    for (let i = 1; i < profile.length; i++) {
      const [x0, y0] = profile[i - 1], [x1, y1] = profile[i];
      beamBetween(stamp, [x0 * side, y0 - 0.014], [x1 * side, y1 - 0.014], 0, length, 0.030, '#405c72');
    }
    for (let row = 0; row < rows; row++) {
      const a = at(row * step - 0.005, side), b = at((row + 1) * step + 0.013, side);
      const column = length / courses;
      for (let i = 0; i <= courses; i++) {
        const start = Math.max(-length / 2, -length / 2 + (i - (row % 2) * 0.47) * column);
        const end = Math.min(length / 2, -length / 2 + (i + 1 - (row % 2) * 0.47) * column);
        if (end - start < 0.015) continue;
        const tint = colors[(row * 11 + i * 5 + Math.floor(i / 3) + side + 3) % colors.length];
        beamBetween(stamp, [a[0], a[1] + 0.013], [b[0], b[1] + 0.019], (start + end) / 2,
          end - start - 0.004, row % 3 === 0 ? 0.026 : 0.023, tint, tile);
      }
    }
  }
  const ridge = profile.at(-1)[1];
  for (let i = 0; i < courses; i++) {
    const width = length / courses;
    stamp(tile, colors[i % colors.length], [0, ridge + 0.018, (i + 0.5) * width - length / 2], [0.093, 0.035, width - 0.003]);
  }
}

function dock(stamp) {
  const boards = [];
  const point = new Vector3();
  const { up, right, forward } = workshopSite;
  for (const [runIndex, run] of dockRuns.entries()) {
    const { left, right: east, back, front, across } = run;
    const cross = across ? front - back : east - left;
    const count = Math.round(cross / 0.092);
    const step = cross / count;
    for (let index = 0; index < count; index++) {
      const inset = (Math.sin(index * 4.9 + runIndex) + 1) * 0.003;
      const x = across ? (left + east) / 2 : left + (index + 0.5) * step;
      const z = across ? back + (index + 0.5) * step : (back + front) / 2;
      const wood = new BoxGeometry(across ? east - left - inset : step - 0.003, 0.034,
        across ? step - 0.003 : front - back - inset, across ? 5 : 1, 1, across ? 1 : 9);
      const p = wood.attributes.position;
      const colors = [];
      const tint = new Color(boardPaint[(index * 3 + runIndex * 2) % boardPaint.length]);
      for (let i = 0; i < p.count; i++) {
        dockPoint(x + p.getX(i), z + p.getZ(i), p.getY(i) - 0.017, point);
        p.setXYZ(i, point.dot(right), point.dot(up), point.dot(forward));
        colors.push(tint.r, tint.g, tint.b);
      }
      wood.setAttribute('color', new Float32BufferAttribute(colors, 3));
      wood.computeVertexNormals();
      boards.push(wood);
    }
  }
  const surface = mergeGeometries(boards);
  surface.userData.walkable = true;
  boards.forEach(board => board.dispose());
  stamp(surface, '#ffffff', [0, 0, 0], [1, 1, 1], [0, 0, 0],
    new MeshLambertMaterial({ map: brushTexture(), flatShading: true, vertexColors: true }));

  for (const [x, z] of [[-.71, -.35], [-.71, .351], [-.55, .465], [-.11, .464], [-.068, .705], [.047, .718],
    [.485, .718], [.486, .498], [.563, .453], [.56, -.44], [.13, -.447], [-.55, -.445]]) {
    dockPoint(x, z, 0, point);
    const [east, y, north] = [point.dot(right), point.dot(up), point.dot(forward)];
    stamp('disk', honey, [east, y - 0.005, north], [0.053, 0.118, 0.053]);
    stamp('disk', cutEdge, [east, y + 0.054, north], [0.050, 0.010, 0.050]);
  }
}

function timberWall(stamp, width, bottom, height, z) {
  for (let row = 0; row < 5; row++) {
    stamp('box', row % 2 ? '#cf9e69' : paleWood, [0, bottom + (0.5 + row) * height / 5, z],
      [width, height / 5 - 0.003, 0.032]);
  }
}

function window(stamp, x, y, z, width, height) {
  stamp('box', shadow, [x, y, z], [width + 0.034, height + 0.033, 0.023]);
  stamp('box', paleWood, [x, y, z + 0.012], [width + 0.011, height + 0.010, 0.023]);
  stamp('box', blueGlass, [x, y, z + 0.025], [width - 0.018, height - 0.018, 0.010]);
  stamp('box', beam, [x, y, z + 0.033], [0.013, height, 0.013]);
  stamp('box', cutEdge, [x, y, z + 0.033], [width - 0.012, 0.012, 0.013]);
  stamp('box', honey, [x, y - height / 2 - 0.014, z + 0.027], [width + 0.042, 0.016, 0.052]);
}

function chimney(stamp, x, z, start, top, size, warm) {
  const color = warm ? '#c3905b' : honey;
  stamp('box', color, [x, (start + top) / 2, z], [size * 0.77, top - start, size * 0.72]);
  stamp('box', beam, [x, top - 0.017, z], [size * 0.77, 0.014, size * 0.72]);
  for (const side of [-1, 1]) {
    stamp('box', cutEdge, [x + side * size * 0.38, top + 0.018, z], [size * 0.25, 0.070, size]);
    stamp('box', paleWood, [x, top + 0.018, z + side * size * 0.38], [size * 0.58, 0.070, size * 0.25]);
    stamp('box', paleWood, [x, top - 0.091, z + side * size * 0.36], [size * 0.75, 0.023, 0.009]);
  }
}

function vessel(stamp, x, y, z, scale, isBarrel) {
  stamp(isBarrel ? barrel : bucket, isBarrel ? '#a46e45' : '#637579', [x, y, z], [scale, scale, scale]);
  for (const level of [0.22, 0.79]) {
    const size = scale * (level > 0.5 ? 0.979 : 0.961);
    stamp('disk', isBarrel ? '#597b9a' : '#828e8b', [x, y + scale * level, z],
      [size, isBarrel && level < 0.5 ? 0.031 : 0.016, size]);
  }
  if (isBarrel) stamp('disk', '#70462f', [x, y + scale, z], [scale * .83, 0.012, scale * .83]);
}

function crate(stamp, x, y, z, size, turn) {
  stamp('box', honey, [x, y + size / 2, z], [size, size, size], [0, turn, 0]);
  const trim = face(stamp, x, z, turn);
  trim('box', beam, [0, y + size / 2, size / 2 + 0.002], [size * 0.83, size * 0.78, 0.012]);
  for (const side of [-1, 1]) {
    trim('box', cutEdge, [side * size * .425, y + size / 2, size / 2 + 0.013], [0.018, size, 0.014]);
  }
  beamBetween(trim, [-size * .4, y + size * .17], [size * .4, y + size * .83], size / 2 + .012, .016, .019, paleWood);
}

function dockSurface(x, z) {
  const point = dockPoint(x, z, -0.004, new Vector3());
  return [point.dot(workshopSite.right), point.dot(workshopSite.up), point.dot(workshopSite.forward)];
}

function entrance(stamp) {
  const z = 0.35, x = 0.043;
  stamp(arch, '#495f78', [x, 0.051, z], [0.24, 0.321, 0.040]);
  stamp(arch, shadow, [x, 0.055, z + 0.022], [0.168, 0.279, 0.015]);
  stamp(arch, '#805738', [x, 0.061, z + 0.031], [0.146, 0.265, 0.014]);
  for (const side of [-1, 1]) {
    stamp('box', slate, [x + side * 0.109, 0.126, z + 0.015], [0.038, 0.13, 0.040]);
    stamp('box', honey, [x + side * 0.028, 0.169, z + 0.042], [0.020, 0.192, 0.013]);
  }
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI * i / 6;
    stamp(tile, i % 2 ? '#647d96' : '#546d86', [x + Math.cos(a) * .101, .262 + Math.sin(a) * .089, z + .023],
      [.037, .035, .026], [Math.PI / 2, 0, a - Math.PI / 2]);
  }
  stamp('box', '#47342a', [x, 0.158, z + 0.044], [0.007, 0.194, 0.010]);
  stamp('stone', '#c49456', [x + 0.014, 0.163, z + 0.051], [0.014, 0.014, 0.014]);
  window(stamp, -0.208, 0.229, 0.352, 0.202, 0.170);
  stamp('box', beam, [0.385, 0.349, 0.382], [0.034, 0.306, 0.035]);
  stamp('box', '#685849', [0.394, 0.454, 0.438], [0.024, 0.024, 0.134]);
  stamp(hoop, '#77736b', [0.407, 0.438, 0.495], [0.066, 0.067, 0.064]);
  stamp('disk', '#8d5e2c', [0.391, 0.350, 0.49], [0.158, 0.039, 0.164], [Math.PI / 2, 0, 0]);
  stamp('disk', '#ba8840', [0.391, 0.35, 0.513], [0.133, 0.012, 0.14], [Math.PI / 2, 0, 0]);
  for (const a of [-0.8, 0.8]) {
    stamp('box', '#845826', [0.391, 0.35, 0.522], [0.013, 0.084, 0.008], [0, 0, a]);
  }
  stamp('box', '#d2a052', [0.391, 0.35, 0.527], [0.025, 0.025, 0.007], [0, 0, Math.PI / 4]);
}

function gallery(stamp) {
  stamp('box', honey, [0, 0.475, 0.36], [0.829, 0.050, 0.231]);
  stamp('box', beam, [0, 0.440, 0.436], [0.861, 0.031, 0.033]);
  stamp('box', cutEdge, [0, 0.611, 0.451], [0.768, 0.035, 0.038]);
  const uprights = [-0.367, -0.219, -0.073, 0.073, 0.219, 0.367];
  for (const [i, x] of uprights.entries()) {
    stamp('box', honey, [x, 0.548, 0.454], [0.027, 0.126, 0.030]);
    if (i === uprights.length - 1) continue;
    const next = uprights[i + 1];
    beamBetween(stamp, [x, 0.493], [next, 0.598], 0.456, 0.025, 0.021, paleWood);
    beamBetween(stamp, [x, 0.598], [next, 0.493], 0.453, 0.023, 0.018, honey);
  }
  stamp('box', honey, [0.032, 0.802, 0.372], [0.044, 0.596, 0.048]);
  stamp('box', beam, [0, 0.745, 0.377], [0.606, 0.041, 0.052]);
  for (const x of [-0.265, 0.265]) {
    beamBetween(stamp, [x, 0.52], [x * 0.47, 0.737], 0.375, 0.041, 0.039, honey);
  }
  stamp('box', beam, [.158,.562,.394], [.313,.027,.135]);
  stamp(arch, honey, [0.024, 0.826, 0.359], [0.181, 0.32, 0.040]);
  stamp(arch, '#665054', [0.024, 0.842, 0.385], [0.132, 0.277, 0.017]);
  for (const x of [-.015, .024, .063]) {
    stamp('box', '#7d5750', [x, 0.955, 0.395], [0.013, 0.208, 0.010]);
  }
  for (const [x, y, color, size] of [[-.208,.551, '#d7d0a9', .071], [-.129,.57, '#b1825a', .059],
    [.108,.596, '#9eae79', .077], [.185,.61, '#d2bc90', .084], [.276,.607, '#a886a1', .054]]) {
    stamp('stone', color, [x, y + size / 2, .395], [size, size * 1.08, size], [0, x * 2, 0]);
    stamp('disk', cutEdge, [x, y + size, .395], [size * .47, .020, size * .47]);
  }
}

function leftDormer(stamp) {
  const side = face(stamp, -0.472, 0.015, -Math.PI / 2);
  for (const sideX of [-0.088, 0.088]) {
    side('box', slate, [sideX, 0.052, 0.118], [0.065, 0.108, 0.081]);
    side('box', paleWood, [sideX, 0.213, 0.118], [0.041, 0.275, 0.059]);
    beamBetween(side, [sideX, .23], [sideX * .32,.326], .146, .032, .029, beam);
  }
  side('box', shadow, [0, 0.192, -0.003], [0.194, 0.273, 0.036]);
  side('box', beam, [0, 0.349, 0.071], [0.302, 0.063, 0.241]);
  side('box', paleWood, [0, 0.523, 0.052], [0.273, 0.292, 0.210]);
  side(cut([[-0.135, .662], [.135, .662], [0, .821]]), paleWood, [0, 0, 0.061], [1, 1, .212]);
  for (const x of [-.107, -.053, .054, .106]) {
    side('box', honey, [x, 0.514, 0.16], [.011, .255, .014]);
  }
  side('box', shadow, [0.024, 0.519, 0.168], [.076, .153, .027]);
  side('box', beam, [.027, .522, .182], [.063, .137, .021]);
  side('box', '#573f30', [.026, .523, .195], [.043, .108, .012]);
  side('box', cutEdge, [.026, .448, .189], [.104, .018, .036]);
  const dormerRoof = face(stamp, -0.503, 0.015, -Math.PI / 2);
  roof(dormerRoof, [[.168,.646],[.113,.699],[0,.83]], .361, dormerPaint, 4, 4);

  chimney(stamp, -.619, -.207, .204, .748, .190, false);
  stamp('box', beam, [-.616, .367, -.21], [.168, .061, .170]);
  beamBetween(stamp, [-.602,.328], [-.492,.449], -.22, .076, .050);
  // A small slate ventilator sits higher up in the same roof slope.
  bandVent(stamp);
}

function bandVent(stamp) {
  stamp('box', '#4a6378', [-.298, .797, .161], [.099, .090, .132], [0, 0, .88]);
  beamBetween(stamp, [-.360,.782], [-.260,.871], .161, .158, .026, '#6b879e', tile);
}

export function buildWorkshop(stamp) {
  dock(stamp);
  stamp('box', '#566573', [0, 0.037, 0], [0.775, 0.157, 0.699]);
  stamp('box', '#cba376', [0, 0.261, 0], [0.758, 0.425, 0.675]);
  stamp(gable, paleWood, [0, 0, 0], [1, 1, 0.667]);
  for (const z of [-.336, .336]) {
    const wall = face(stamp, 0, z, z < 0 ? Math.PI : 0);
    timberWall(wall, .725, .098, .334, 0);
    for (const [row, planking] of gableBoards.entries()) {
      wall(planking, row % 2 ? honey : paleWood, [0, 0, .010], [1, 1, .023]);
    }
    for (const x of [-.367,.367]) {
      wall('box', beam, [x, 0.302, .017], [.054,.386,.042]);
      wall('box', slate, [x, .139, .031], [.082,.209,.073]);
      wall('box', stone, [x, .063, .027], [.106,.071,.088]);
      beamBetween(wall, [x,.529], [0,1.337], .015, .028,.036,beam);
    }
  }

  const right = face(stamp, .377, 0, Math.PI / 2);
  timberWall(right, .637, .102, .365, .006);
  window(right, -.125, .194, .017, .179, .154);
  right('box', beam, [.182,.259,.013], [.152,.281,.032]);
  for (const x of [.132,.176,.220]) right('box', honey, [x,.257,.033], [.031,.250,.015]);
  right('box', paleWood, [.18,.246,.043], [.182,.025,.031]);
  right('box', slate, [0,.106,.012], [.625,.105,.044]);

  const back = face(stamp, 0, -.35, Math.PI);
  window(back, -.084, .251, 0, .254, .167);
  back(arch, '#754c34', [.024,.852,0], [.155,.263,.028]);
  for (const x of [-.023,.024,.069]) back('box', honey, [x,.952,.019], [.012,.164,.012]);
  back('box', beam, [0,.746,.011], [.538,.038,.030]);
  for (const side of [-1,1]) beamBetween(back,[side*.29,.506],[side*.047,.799],.021,.037,.033,honey);

  roof(stamp, slope, .916, tilePaint, 11, 6);
  chimney(stamp, .188, -.21, .816, 1.284, .229, true);
  leftDormer(stamp);
  gallery(stamp);
  entrance(stamp);
  vessel(stamp, ...dockSurface(.327, .586), .160, true);
  const [pailX, pailY, pailZ] = dockSurface(-.163, .438);
  vessel(stamp, pailX, pailY, pailZ, .115, false);
  for (let i = 0; i < 5; i++) {
    stamp('box', i % 2 ? '#896d50' : '#a29b86', [pailX - .031 + i * .016, pailY + .15 + i % 3 * .015, pailZ],
      [.012,.120 + i % 2 * .020,.012], [.17, i, (i - 2) * .104]);
  }
  const [crateX, crateY, crateZ] = dockSurface(-.592, .343);
  crate(stamp, crateX, crateY, crateZ, .145, .15);
  crate(stamp, ...dockSurface(-.469, .361), .124, -.09);
  crate(stamp, crateX + .027, crateY + .145, crateZ - .023, .119, .08);
  crate(stamp, ...dockSurface(-.620, .206), .105, -.06);
}
