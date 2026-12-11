import {
  BufferGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, Float32BufferAttribute, DoubleSide,
  LatheGeometry, MeshLambertMaterial, Shape, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { omitFlatCap } from './building-geometry.js';
import { pavilionGround, pavilionStakes } from './pavilion-site.js';
import { brushTexture } from '../rendering/pigment.js';

const turn = 2 * Math.PI;
const gold = '#dfa641';
const gilt = '#efb64e';
const brass = '#b9782e';
const red = '#b53b2e';
const vermilion = '#c74832';
const teal = '#3d8889';
const cream = '#eddbab';
const silver = '#b8c4bd';
const cloth = new MeshLambertMaterial({ map: brushTexture(), side: DoubleSide, vertexColors: true });
const zero = [0, 0, 0];
const heightScale = 0.81;

function clothSheet(columns, rows, pointAt) {
  const points = [];
  const uv = [];
  const indices = [];
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const u = column / columns;
      const v = row / rows;
      points.push(...pointAt(u, v));
      uv.push(u, v);
      if (row === rows || column === columns) continue;
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function polar(angle, radius, y) {
  return [Math.sin(angle) * radius, y, Math.cos(angle) * radius];
}

function cord(points, radius, segments = points.length * 2, closed = false) {
  const curve = new CatmullRomCurve3(points.map(point => new Vector3(...point)), closed);
  return new TubeGeometry(curve, segments, radius, 6, closed);
}

function lathe(profile, segments = 32) {
  return new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), segments);
}

const canopyCurve = new CatmullRomCurve3([
  [0.152, 0.881], [0.257, 0.853], [0.371, 0.806], [0.471, 0.739],
  [0.528, 0.669], [0.552, 0.604], [0.547, 0.550],
].map(([r, y]) => new Vector3(r, y, 0)));

function roofWidth(v) {
  // The red gores widen on the shoulder, then taper back to points at the gold braid.
  return v < 0.45 ? 0.23 + 0.35 * v : 0.388 - 0.369 * (v - 0.45) / 0.55;
}

function canopy(paint) {
  const count = 8;
  const panel = turn / count;
  const roofPoint = (angle, v, lift = 0) => {
    const { x, y } = canopyCurve.getPoint(v);
    return polar(angle, x + lift * 0.65, y + lift);
  };
  for (let index = 0; index < count; index++) {
    const center = index * panel;
    paint(clothSheet(7, 14, (u, v) => roofPoint(center + panel * (u * 2 - 1) * roofWidth(v), v)),
      index % 2 ? red : vermilion);
    paint(clothSheet(7, 14, (u, v) => {
      const width = roofWidth(v);
      return roofPoint(center + panel * (width + u * (1 - width * 2)), v);
    }), cream);
    for (const side of [-1, 1]) {
      paint(clothSheet(2, 9, (u, v) => {
        const t = v * 0.56;
        return roofPoint(center + side * panel * (roofWidth(t) + u * 0.17 * (1 - v)), t, 0.002);
      }), '#397b79');
      const seam = Array.from({ length: 14 }, (_, row) => {
        const v = row / 13;
        return roofPoint(center + side * panel * roofWidth(v), v, 0.003);
      });
      paint(cord(seam, 0.0062, 22), gold);
    }
  }

  paint(lathe([[0, 0.545], [0.533, 0.545], [0.55, 0.569], [0.55, 0.605]]), brass);
  for (const strand of [0, Math.PI]) {
    const braid = Array.from({ length: 192 }, (_, index) => {
      const angle = index / 192 * turn;
      const twist = 31 * angle + strand;
      return polar(angle, 0.551 + 0.012 * Math.cos(twist), 0.566 + 0.014 * Math.sin(twist));
    });
    paint(cord(braid, 0.014, 248, true), strand ? gold : gilt);
  }
}

function skirt(paint) {
  const opening = 0.47;
  const panels = 18;
  const width = (turn - 2 * opening) / panels;
  function wall(angle, t) {
    const fold = Math.sin((angle - opening) / width * turn * 1.5) * (0.006 + 0.012 * t);
    const radius = 0.489 - 0.045 * Math.sin(Math.PI * t) + 0.070 * t ** 1.7 + fold;
    const [x, , z] = polar(angle, radius, 0);
    return [x, 0.584 + (pavilionGround(x, z) - 0.025 - 0.584) * t, z];
  }
  for (let index = 0; index < panels; index++) {
    const start = opening + index * width;
    paint(clothSheet(6, 10, (u, v) => wall(start + width * u, v)),
      index % 2 ? teal : red, (u, v) => 0.91 + 0.085 * Math.sin(u * Math.PI * 3) + v * 0.035);
    paint(clothSheet(1, 10, (u, v) => {
      const angle = start + (u - 0.5) * 0.030;
      const [x, y, z] = wall(angle, v);
      return [x + Math.sin(angle) * 0.003, y, z + Math.cos(angle) * 0.003];
    }), '#b57946');
  }

  for (const side of [-1, 1]) {
    paint(clothSheet(20, 13, (u, v) => {
      const x = side * (0.103 + 0.091 * v + (0.117 + 0.055 * v) * u + 0.019 * Math.sin(Math.PI * v));
      const fold = Math.cos(u * turn * 3 + v * 0.46) * (0.008 + v * 0.011);
      const z = 0.519 + v * 0.055 - x * x * 0.59 + fold;
      const bottom = pavilionGround(x, z) - 0.020 + 0.006 * Math.cos(u * turn * 3);
      return [x, 0.56 + (bottom - 0.56) * v, z];
    }), '#e7aa36', (u, v) => 0.89 + 0.095 * Math.cos(u * turn * 3 + v * 0.46) + v * 0.03);
  }
}

function crest(paint) {
  const curls = [
    [[0, .503], [.071, .530], [.146, .557], [.214, .553], [.232, .532], [.212, .517], [.194, .531]],
    [[.011, .517], [.053, .546], [.059, .575], [.033, .585], [.018, .566], [.038, .552]],
    [[.079, .556], [.112, .607], [.145, .625], [.174, .599], [.154, .571], [.129, .581]],
    [[.169, .571], [.224, .612], [.268, .610], [.292, .589], [.277, .562], [.245, .559], [.232, .584], [.253, .589]],
  ];
  for (const side of [-1, 1]) {
    for (const [index, profile] of curls.entries()) {
      const points = profile.map(([x, y]) => [side * x, .554 + (y - .554) * 1.16,
        Math.sqrt(0.562 ** 2 - x * x) + 0.015]);
      paint(cord(points, index === 0 ? 0.021 : 0.016, 17), index === 0 ? gilt : gold);
    }
  }
  const pendant = new SphereGeometry(1, 12, 8).scale(0.033, 0.031, 0.018).translate(0, 0.499, 0.583);
  paint(pendant, gilt);
}

function crown(paint) {
  // The canopy and its continuous brass ceiling enclose the underside of the crown.
  paint(omitFlatCap(lathe([[0, .852], [.169, .852], [.183, .875], [.179, .931], [.151, .968],
    [.105, 1.004], [.061, 1.037], [.033, 1.044], [0, 1.047]]), 1, .852), red);
  paint(lathe([[.172, .859], [.183, .86], [.191, .873], [.188, .886], [.179, .891]]), gold);
  for (let index = 0; index < 8; index++) {
    const angle = index * turn / 8;
    const trim = [[-.17, .881], [-.14, .908], [-.068, .918], [0, .960], [.068, .918], [.14, .908], [.17, .881]];
    paint(cord(trim.map(([a, y]) => polar(angle + a, 0.184 - (y - .881) * .21, y)), 0.0095, 15), gilt);
    if (index === 0) {
      paint(cord([[0, .962], [-.07, .925], [0, .907], [.07, .925], [0, .962]]
        .map(([a, y]) => polar(a, .191 - (y - .881) * .22, y)), .008, 14), gilt);
    }
    paint(cord([[.173, .929], [.142, .971], [.101, 1.005], [.046, 1.039]]
      .map(([r, y]) => polar(angle + turn / 16, r + 0.003, y)), 0.0035, 9), '#c04b34');
    for (const [r, y, size] of [[0.170, .950, .015], [.112, 1.002, .012]]) {
      const globe = new SphereGeometry(1, 9, 6).scale(size, size, 0.005)
        .rotateX(-0.66).translate(0, y, r).rotateY(angle);
      paint(globe, gold);
    }
  }
  paint(lathe([[0, 1.04], [.033, 1.04], [.045, 1.057], [.049, 1.082], [.037, 1.105],
    [.021, 1.113], [.015, 1.13], [.010, 1.359], [0, 1.363]], 20), gold);
  paint(new SphereGeometry(0.024, 12, 8).translate(0, 1.366, 0), gilt);

  const flag = new Shape();
  flag.moveTo(0.005, 1.332);
  flag.bezierCurveTo(.091, 1.376, .163, 1.294, .286, 1.354);
  flag.bezierCurveTo(.274, 1.328, .237, 1.305, .205, 1.297);
  flag.bezierCurveTo(.238, 1.284, .281, 1.292, .302, 1.306);
  flag.bezierCurveTo(.279, 1.243, .214, 1.241, .157, 1.255);
  flag.bezierCurveTo(.090, 1.268, .054, 1.288, .005, 1.258);
  flag.closePath();
  const pennant = new ExtrudeGeometry(flag, { depth: 0.004, bevelEnabled: false, curveSegments: 10 });
  const positions = pennant.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    positions.setZ(i, positions.getZ(i) + 0.009 * Math.sin(24 * x) * Math.sin(Math.PI * x / 0.56));
  }
  pennant.computeVertexNormals();
  paint(pennant, '#c23f2a');
}

function chest(stamp, x, y, z, scale, angle, color) {
  const place = (shape, tone, [dx, dy, dz], size) => stamp(shape, tone, [
    x + scale * (dx * Math.cos(angle) + dz * Math.sin(angle)), y + scale * dy,
    z + scale * (dz * Math.cos(angle) - dx * Math.sin(angle)),
  ], size.map(value => value * scale), [0, angle, 0]);
  place('box', color, [0, .049, 0], [.174, .095, .114]);
  place('box', '#bd883a', [0, .008, 0], [.180, .018, .120]);
  place('box', '#cf9a45', [0, .097, 0], [.182, .025, .123]);
  place('box', color, [0, .111, 0], [.151, .005, .093]);
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) place('box', gold, [side * .081, .049, end * .052], [.014, .091, .013]);
  }
  place('box', gold, [0, .076, .061], [.027, .027, .009]);
}

function details(paint, stamp) {
  const inside = '#574039';
  paint(clothSheet(32, 7, (u, v) => {
    const [x, , z] = polar(u * turn, v * 0.478, 0);
    return [x, pavilionGround(x, z) + 0.023, z];
  }), '#8f5d3f', (u, v) => .67 + .29 * v * Math.max(0, Math.cos(u * turn)));
  paint(clothSheet(26, 6, (u, v) => {
    const angle = 1.37 + u * (turn - 2.74);
    const [x, , z] = polar(angle, 0.405 + .045 * v, 0);
    return [x, 0.548 + (pavilionGround(x, z) - .014 - .548) * v, z];
  }), inside, (u) => .78 + .13 * Math.cos(u * turn * 7));
  chest(stamp, .135, pavilionGround(.135, .222) + .022, .222, .93, -.19, '#783d38');
  for (const side of [-1, 1]) {
    const x = side * .208;
    stamp('box', '#78523d', [x, .225, -.195], [.027, .49, .026]);
    paint(cord([[x, .13, -.176], [x + .025 * side, .167, -.176],
      [x + .013 * side, .202, -.176], [x - .012 * side, .190, -.176], [x, .175, -.176]], .0045), '#a16e48');
  }
  const club = lathe([[0, 0], [.017, 0], [.029, .026], [.019, .065], [.010, .086], [.010, .118], [0, .12]], 9);
  for (const [x, z, angle, color] of [[-.162, .241, -.51, '#599492'], [-.213, .194, .39, '#c48b42']]) {
    stamp(club, color, [x, pavilionGround(x, z) + .030, z], [1, 1, 1], [.73, 0, angle]);
  }
  for (const { angle, radius } of pavilionStakes) {
    const [x, , z] = polar(angle, radius, 0);
    const ground = pavilionGround(x, z);
    paint(cord([polar(angle, .542, .562), polar(angle, .616, .262),
      polar(angle, .697, ground + .102), [x, ground + .032, z]], .0055, 16), '#a06841');
    stamp('disk', '#916045', [x, ground + .011, z], [.028, .10, .028], [.12, 0, -.12]);
    stamp('disk', '#bd8d50', [x, ground + .045, z], [.038, .017, .038]);
  }

  chest(stamp, .447, pavilionGround(.447, .595) + .005, .595, 1.26, -.22, '#3c696d');
  for (const [x, z, tilt] of [[.350, .537, .16], [.394, .535, -.16]]) {
    const hoop = new TorusGeometry(.091, .008, 7, 24).rotateX(-.26).rotateY(tilt)
      .translate(x, pavilionGround(x, z) + .086, z);
    paint(hoop, silver);
  }
  paint(new SphereGeometry(.048, 13, 9).translate(.342, pavilionGround(.342, .653) + .041, .653), vermilion);
}

export function buildPavilion(stamp) {
  const parts = [];
  const pigment = new Color();
  function paint(geometry, tone, shade = () => 1) {
    const tint = new Color(tone);
    const uv = geometry.getAttribute('uv');
    const positions = geometry.getAttribute('position');
    const normals = geometry.getAttribute('normal');
    const colors = [];
    const normal = new Vector3();
    for (let index = 0; index < uv.count; index++) {
      pigment.copy(tint).multiplyScalar(shade(uv.getX(index), uv.getY(index))).toArray(colors, index * 3);
      // Flatten the silhouette above the terrace while keeping the hems and ropes on the ground.
      if (positions.getY(index) <= 0) continue;
      positions.setY(index, positions.getY(index) * heightScale);
      normal.fromBufferAttribute(normals, index);
      normal.y /= heightScale;
      normal.normalize();
      normals.setXYZ(index, normal.x, normal.y, normal.z);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    parts.push(geometry.index ? geometry : mergeVertices(geometry));
  }
  canopy(paint);
  skirt(paint);
  crest(paint);
  crown(paint);
  details(paint, stamp);
  stamp(mergeGeometries(parts), '#ffffff', zero, [1, 1, 1], zero, cloth);
}
