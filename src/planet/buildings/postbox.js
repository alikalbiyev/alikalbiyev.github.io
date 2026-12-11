import {
  CatmullRomCurve3, Color, CylinderGeometry, Euler, ExtrudeGeometry, Float32BufferAttribute,
  LatheGeometry, MeshLambertMaterial, OctahedronGeometry, Path, Quaternion, Shape, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { brushTexture } from '../rendering/pigment.js';
import { postboxGround, postboxParcels } from './postbox-site.js';

const pine = '#a9774d';
const endGrain = '#b88858';
const oak = '#7e5738';
const bronze = '#94744b';
const raisedBronze = '#bd9b60';
const darkBronze = '#645846';
const cream = '#ecdbb0';
const wax = '#ab4c3b';
const darkBlue = '#2d455d';
const panelBlues = ['#416b8b', '#3c6483', '#497392', '#3b6283', '#456b89'];
const slates = ['#52657f', '#62748b', '#4b5e77', '#586982', '#61748c', '#4c6079'];
const plain = new MeshLambertMaterial({ map: brushTexture(), vertexColors: true });
const timber = new MeshLambertMaterial({ map: brushTexture(), flatShading: true, vertexColors: true });
const silver = '#798086';
const origin = [0, 0, 0];

function trace(path, points) {
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  path.closePath();
  return path;
}

function cut(points, depth, bevel = 0, hole) {
  const shape = trace(new Shape(), points);
  if (hole) shape.holes.push(trace(new Path(), hole));
  return new ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
  }).translate(0, 0, -depth / 2);
}

const cylinder = new CylinderGeometry(0.5, 0.5, 1, 12);
const oval = new SphereGeometry(1, 10, 7);
const ring = new TorusGeometry(1, 0.14, 6, 18);
const seal = new CylinderGeometry(1, 0.91, 1, 12).rotateX(Math.PI / 2);
const leaf = cut([[0,-0.49],[0.26,-0.24],[0.36,0.065],[0.10,0.40],[0,0.57],[-0.23,0.26],[-0.32,0.02],[-0.19,-0.25]], 0.095);
const tile = cut([[-.50,-.41],[-.37,-.50],[.36,-.50],[.50,-.38],[.50,.42],
  [.40,.50],[-.40,.50],[-.50,.38]], 0.32, 0.072).rotateX(-Math.PI / 2);

const ridge = new CatmullRomCurve3([
  [0, .983], [.039, .954], [.071, .869], [.113, .789], [.164, .741], [.215, .716], [.259, .729],
].map(([x,y]) => new Vector3(x,y,0)));

function roofHeight(y, z) {
  return y - Math.max(0, y - 0.72) * 0.34 * (0.26 - z) / 0.52;
}

function lathe(profile, segments = 16) {
  return new LatheGeometry(profile.map(([x,y]) => new Vector2(x,y)), segments);
}

function rod(stamp, color, start, end, diameter) {
  const a = new Vector3(...start);
  const b = new Vector3(...end);
  const axis = b.clone().sub(a);
  const length = axis.length();
  const rotation = new Euler().setFromQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0), axis.normalize()));
  stamp(cylinder, color, a.lerp(b, .5).toArray(), [diameter, length, diameter], [rotation.x, rotation.y, rotation.z]);
}

function pipe(points, radius, segments = points.length * 2) {
  return new TubeGeometry(new CatmullRomCurve3(points.map(p => new Vector3(...p))), segments, radius, 6, false);
}

function spiral(x, y, z, radius, face = 1) {
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const a = t * Math.PI * 2.25;
    const r = radius * (0.12 + 0.88 * t);
    return [x + Math.cos(a) * r * face, y + Math.sin(a) * r, z];
  });
}

function jewel(stamp, [x,y,z], width, height) {
  const stone = new OctahedronGeometry(1);
  const colors = [];
  const shade = new Color();
  const facets = ['#bc75d2', '#995ab0', '#d598d9', '#9b68b8', '#884da1', '#c883ca', '#a066b4', '#d6a4dc'];
  for (const tone of facets) {
    for (let i = 0; i < 3; i++) shade.set(tone).toArray(colors, colors.length);
  }
  stone.setAttribute('color', new Float32BufferAttribute(colors, 3));
  stamp(stone, '#ffffff', [x,y,z], [width,height,width], [0,Math.PI / 8,0], crystalFinish);
}

const crystalFinish = new MeshLambertMaterial({ vertexColors: true });

function timberPost(stamp) {
  const profile = [[0,-.052],[.092,-.052],[.099,-.015],[.089,.063],[.079,.16],[.077,.268],
    [.096,.339],[.111,.377],[.102,.425],[0,.43]];
  stamp(lathe(profile, 11), pine, origin, [1,1,1]);
  for (let index = 0; index < 11; index++) {
    const a = (index + .5) * Math.PI * 2 / 11;
    const s = Math.sin(a), c = Math.cos(a);
    const cutLength = index % 3 === 0 ? .31 : .22 + .026 * (index % 3);
    const split = [[s*.089,.032,c*.089],[s*.082,.13,c*.082],[s*.078,.211,c*.078],[s*.079,cutLength,c*.079]];
    stamp(pipe(split, .0023), index % 3 === 0 ? '#cc9b65' : '#69482f', origin, [1,1,1]);
  }
  stamp(lathe([[.088,.028],[.109,.028],[.111,.038],[.109,.066],[.101,.073],[.087,.073]]),
    darkBronze, origin, [1,1,1]);
  for (const y of [.031,.069]) stamp(cylinder, bronze, [0,y,0], [.227,.009,.227]);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    stamp(oval, raisedBronze, [.108 * Math.sin(a),.051,.108 * Math.cos(a)], [.007,.007,.007]);
  }
  for (const side of [-1,1]) {
    const brace = cut([[0,.28],[side * .041,.294],[side * .172,.396],[side * .169,.429],[side * .064,.425]], .047, .005);
    stamp(brace, oak, [0,0,.101], [1,1,1]);
    stamp(brace, pine, [0,0,-.102], [1,1,1]);
    const root = [[side*.064,.101,-.018],[side*.103,.048,-.032],[side*.143,-.016,-.041]];
    stamp(pipe(root,.015), oak, origin, [1,1,1]);
  }

  const vine = Array.from({ length: 27 }, (_, i) => {
    const t = i / 26;
    const a = t * 7 - 2.6;
    const r = .084 + Math.max(0,t - .73) * .25;
    return [Math.sin(a) * r,.118 + t * .32,Math.cos(a) * r];
  });
  stamp(pipe(vine, .0047, 38), '#856644', origin, [1,1,1]);
  for (const index of [2,4,7,10,13,16,19,21,24]) {
    const [x,y,z] = vine[index];
    const a = Math.atan2(x,z);
    for (const side of [-1,1]) {
      stamp(leaf, index % 2 ? '#6e854b' : '#809653', [x*1.08,y+(side===1?.009:-.012),z*1.08],
        [.024,.033,.020], [0,a,side * .91]);
    }
  }
}

function arch(halfWidth, bottom, shoulder, rise) {
  return [[-halfWidth,bottom],[halfWidth,bottom], ...Array.from({ length: 15 }, (_, i) => {
    const a = i * Math.PI / 14;
    return [halfWidth * Math.cos(a), shoulder + rise * Math.sin(a)];
  })];
}

function waxSeal(stamp, [x,y,z], size, angle = 0) {
  stamp(seal, wax, [x,y,z], [size,size,.006], [0,angle,0]);
  stamp(ring, '#c16a4c', [x + .003 * Math.sin(angle),y,z + .003 * Math.cos(angle)],
    [size * .69,size * .69,.009], [0,angle,0]);
  stamp(oval, '#d09562', [x + .004 * Math.sin(angle),y,z + .004 * Math.cos(angle)],
    [size*.24,size*.24,.003], [0,angle,0]);
}

function mailChute(stamp) {
  const surround = arch(.141,.449,.578,.151);
  const opening = arch(.113,.475,.578,.123);
  stamp(cut(surround,.027,.0035,opening), darkBronze, [0,0,.225], [1,1,1]);
  stamp(cut(arch(.133,.450,.579,.145),.014,.0025,arch(.118,.464,.579,.130)),
    raisedBronze, [0,0,.245], [1,1,1]);
  const inner = arch(.106,.473,.578,.119);
  stamp(cut(inner,.008), '#25262b', [0,0,.097], [1,1,1]);
  stamp('box', '#473825', [0,.463,.182], [.224,.021,.18]);
  stamp(cylinder, bronze, [0,.458,.239], [.024,.229,.024], [0,0,Math.PI / 2]);
  for (const side of [-1,1]) {
    stamp('box', darkBronze, [side*.161,.488,.222], [.038,.056,.015], [0,0,-side*.10]);
    stamp(oval, bronze, [side*.161,.491,.232], [.012,.012,.007]);
    stamp(oval, raisedBronze, [side*.128,.569,.256], [.007,.007,.004]);
  }

  const tray = cut([[-.108,-.081],[.108,-.081],[.121,.062],[.109,.088],[-.106,.088],[-.121,.065]],
    .014,.004).rotateX(Math.PI / 2);
  stamp(tray, '#49596b', [0,.460,.309], [1,1,1], [.20,0,0]);
  for (const x of [-.079,-.028,.025,.081]) {
    stamp(pipe([[x,.484,.230],[x,.472,.289],[x,.453,.384]],.0015,6), '#66778b', origin, [1,1,1]);
  }
  for (const side of [-1,1]) {
    const rim = [[side*.113,.473,.229],[side*.124,.457,.31],[side*.132,.444,.370],[side*.110,.437,.398]];
    stamp(pipe(rim,.0145,13), bronze, origin, [1,1,1]);
    stamp(pipe(rim.map(([x,y,z]) => [x,y+.008,z]),.0045,12), raisedBronze, origin, [1,1,1]);
  }
  stamp(pipe([[-.109,.439,.396],[-.058,.433,.400],[0,.431,.407],[.061,.436,.406],[.112,.443,.391]],.012,15), bronze, origin, [1,1,1]);
  stamp(pipe([[-.109,.447,.396],[-.054,.442,.403],[0,.440,.409],[.062,.445,.407],[.112,.451,.391]],.0045,15),
    raisedBronze, origin, [1,1,1]);
  stamp(oval, raisedBronze, [0,.432,.407], [.019,.019,.014]);
  jewel(stamp, [0,.432,.417], .012, .013);

  const parchment = lathe([[0,-.077],[.034,-.077],[.052,-.074],[.056,-.055],[.054,.055],[.050,.077],
    [.038,.082],[.029,.074],[.030,.056],[.037,.049]], 20);
  const axis = [0,-1.15,-Math.PI / 2];
  stamp(parchment, cream, [.005,.529,.276], [1,1,1], axis, plain);
  stamp(cylinder, '#7b5634', [.026,.529,.323], [.052,.012,.052], axis);
  stamp(lathe([[.054,-.018],[.057,-.016],[.057,.003],[.054,.004]], 20), '#c3a675',
    [.001,.529,.267], [1,1,1], axis);
  stamp(pipe([[-.044,.562,.290],[-.056,.546,.294],[-.057,.524,.289],[-.047,.507,.286]],.0024),
    '#a3855b', origin, [1,1,1]);
  waxSeal(stamp, [-.051,.526,.290], .018, -.95);
}

function housing(stamp) {
  const gable = [[-.193,.437],[.193,.437],[.204,.703],[.165,.736],[.116,.777],
    [.069,.850],[0,.958],[-.069,.850],[-.116,.777],[-.165,.736],[-.204,.703]];
  stamp(cut(gable,.024,.002,arch(.113,.472,.576,.123)), darkBlue, [0,0,.205], [1,1,1]);
  stamp(cut(gable.map(([x,y]) => [x,roofHeight(y,-.206)]),.026,.002), '#3b6281', [0,0,-.206], [1,1,1]);
  stamp('box', oak, [0,.429,0], [.422,.045,.443]);
  stamp('box', '#446681', [0,.452,0], [.381,.022,.416]);

  for (let row = 0; row < panelBlues.length; row++) {
    const y = .478 + row * .049;
    const x = .183 + row * .003;
    for (const side of [-1,1]) {
      stamp('box', panelBlues[(row+(side===1?2:0))%panelBlues.length], [side*x,y,0], [.027,.048,.401]);
      const scuff = [[side*(x+.0145),y+.010,-.147],[side*(x+.015),y+.012,-.063],
        [side*(x+.015),y+.009,.002]];
      stamp(pipe(scuff,.0018,6), row % 2 ? '#61819a' : '#344f68', origin, [1,1,1]);
    }
    stamp('box', panelBlues[row], [0,y,-.221], [.335,.043,.007]);
  }
  for (const side of [-1,1]) {
    stamp('box', '#31536d', [side*.181,.565,-.229], [.024,.285,.022], [0,0,-side*.036]);
    stamp('box', oak, [side*.192,.564,.199], [.034,.267,.041], [0,0,side*.042]);
    stamp('box', silver, [side*.174,.455,.231], [.040,.040,.016], [0,0,side*.08]);
    for (const z of [-.244,.24]) stamp(oval, bronze, [side*.174,.455,z], [.006,.006,.004]);
  }
  stamp('box', oak, [0,.706,-.235], [.407,.024,.016]);
  stamp('box', '#745e42', [0,.552,-.238], [.075,.048,.010], [0,0,.04]);
  stamp('wedge', raisedBronze, [-.019,.557,-.244], [.038,.018,.004], [0,0,-.78]);
  stamp('wedge', raisedBronze, [.019,.557,-.244], [.038,.018,.004], [0,0,-2.37]);
  stamp(oval, bronze, [0,.769,.225], [.021,.022,.009]);
  stamp(ring, darkBronze, [0,.769,.233], [.016,.016,.018]);
  stamp(oval, '#6898b9', [0,.769,.235], [.011,.011,.007]);
  stamp('disk', raisedBronze, [0,.727,.260], [.029,.010,.021], [Math.PI/2,0,Math.PI/4]);
  mailChute(stamp);
}

function roof(stamp) {
  const shingleRows = 6;
  const ivy = [];
  for (const side of [-1,1]) {
    const roofEdge = Array.from({ length: 24 }, (_, i) => {
      const { x,y } = ridge.getPoint(i / 23);
      return [x * side,y,.255];
    });
    for (const end of [-1,1]) {
      const points = roofEdge.map(([x,y,z]) => [x,roofHeight(y,z * end)-.006,z * end]);
      stamp(pipe(points,.019,35), pine, origin, [1,1,1]);
      stamp(pipe(points.map(([x,y,z]) => [x,y+.008,z+end*.010]),.008,34), raisedBronze, origin, [1,1,1]);
      const [x,y,z] = points.at(-1);
      rod(stamp, oak, [x,y-.004,z-end*.007], [x+side*.010,y+.012,z+end*.012], .032);
      stamp(pipe(spiral(x+side*.005,y+.002,z+end*.024,.011,end),.002), endGrain, origin, [1,1,1]);
    }
    for (let row = 0; row < shingleRows; row++) {
      const a = ridge.getPoint(row / shingleRows);
      const b = ridge.getPoint((row + 1) / shingleRows);
      const middle = ridge.getPoint((row + .5) / shingleRows);
      const tilt = z => side * Math.atan2(roofHeight(b.y,z) - roofHeight(a.y,z),b.x - a.x);
      const pitchAngle = -Math.atan2(roofHeight(middle.y,.26) - roofHeight(middle.y,-.26),.52);
      const length = a.distanceTo(b) + .019;
      stamp('box', darkBlue, [side*middle.x,roofHeight(middle.y,0)-.012,0], [length,.015,.515], [pitchAngle,0,tilt(0)]);
      const count = row % 2 ? 7 : 6;
      const pitch = .529 / count;
      for (let column = 0; column < count; column++) {
        const z = -.2645 + pitch * (column + .5);
        const variation = (row * 7 + column * 11 + (side > 0 ? 5 : 0)) % slates.length;
        stamp(tile, slates[variation], [
          side * middle.x, roofHeight(middle.y,z) + .005 + .0017 * Math.sin(row * 2 + column), z,
        ], [length,.027,pitch-.001], [pitchAngle,.025 * Math.sin(column * 5 + row),tilt(z)]);
      }
    }
    rod(stamp, oak, [side*.217,.706,-.257],[side*.217,.706,.258], .035);
  }

  rod(stamp, pine, [0,roofHeight(.978,-.276),-.276],[0,.978,.256], .058);
  const scrolls = [[-.026,.966],[.022,.979]];
  for (const end of [-1,1]) {
    for (const [index,[x,height]] of scrolls.entries()) {
      const z = end * (.281 + index*.005);
      const y = roofHeight(height,z);
      rod(stamp, pine, [x,y,z-end*.037],[x,y,z-end*.006], .066 - index*.008);
      stamp(oval, endGrain, [x,y,z], [.033-index*.004,.034-index*.004,.012]);
      stamp(pipe(spiral(x,y,z+end*.012,.023-index*.004,end),.0035,24), oak, origin, [1,1,1]);
    }
  }
  const cradle = lathe([[0,.989],[.024,.989],[.032,1.002],[.026,1.013],[.039,1.036],[.027,1.042],[.020,1.033],[0,1.032]]);
  stamp(cradle, raisedBronze, [0,0,.226], [1,1,1]);
  for (const side of [-1,1]) {
    stamp(oval, bronze, [side * .030,1.032,.226], [.014,.013,.018], [0,0,side * -.62]);
  }
  jewel(stamp, [0,1.075,.226], .035, .051);

  for (let i = 0; i <= 12; i++) {
    const {x,y} = ridge.getPoint(.14 + i * .062);
    const z = -.197 + .019 * Math.sin(i*.72);
    ivy.push([-x,roofHeight(y,z)+.018,z]);
  }
  stamp(pipe(ivy,.0028,22), '#7c7944', origin, [1,1,1]);
  for (const [i, point] of ivy.entries()) {
    stamp(leaf, ['#75894e','#647c4a','#8b995e'][i%3], point, [.024,.036,.012],
      [-1.03,.47,Math.sin(i*5)*1.6]);
  }
}

function envelope(stamp, [x,y,z], width, height, angle = 0, tilt = 0) {
  const verso = new Quaternion().setFromEuler(new Euler(tilt,angle,0,'YXZ'));
  const face = new Vector3(0,0,1).applyQuaternion(verso);
  const front = [x+face.x*.006,y+face.y*.006,z+face.z*.006];
  const paper = cut([[-.5,-.44],[-.44,-.5],[.44,-.47],[.5,-.35],[.49,.45],
    [.39,.5],[-.5,.49]], .055, .025);
  const flap = cut([[-.48,.47],[0,-.042],[.48,.47]], .05);
  const rotation = new Euler().setFromQuaternion(verso);
  const angles = [rotation.x,rotation.y,rotation.z];
  stamp(paper, cream, [x,y,z], [width,height,.045], angles);
  stamp(flap, '#deca9b', front, [width,height,.035], angles);
  stamp(seal, wax, [front[0]+face.x*.004,front[1]+face.y*.004,front[2]+face.z*.004], [width*.14,width*.14,.005], angles);
  stamp(ring, '#c47455', [front[0]+face.x*.007,front[1]+face.y*.007,front[2]+face.z*.007], [width*.093,width*.093,.006], angles);
}

function parcels(stamp) {
  for (const {x,z,yaw,width,depth,height} of postboxParcels) {
    const y = postboxGround(x,z);
    stamp('box', pine, [x,y + height/2-.006,z], [width,height,depth], [0,yaw,0]);
    stamp('box', endGrain, [x,y+height-.009,z], [width*1.05,.012,depth*1.03], [0,yaw,0]);
    stamp('box', '#c3a477', [x,y+height-.001,z], [.009,.005,depth*1.05], [0,yaw,0]);
    stamp('box', '#c3a477', [x,y+height-.001,z], [width*1.05,.005,.009], [0,yaw,0]);
  }
  envelope(stamp, [-.144,postboxGround(-.144,.112)+.019,.112], .085,.064,-.4,-1.24);
  envelope(stamp, [.124,postboxGround(.124,-.157)+.026,-.157], .073,.055,.42,-1.24);
  for (const [x,z] of [[-.110,-.164],[.094,.123],[-.139,.049],[.162,-.112]]) {
    const y = postboxGround(x,z);
    stamp('stone', '#9c9b89', [x,y+.009,z], [.047,.027,.036], [0,x*9,0]);
    for (const side of [-1,1]) {
      stamp(leaf, '#728950', [x+side*.017,y+.021,z], [.013,.045,.015], [-.25,side*.59,side*.66]);
    }
  }
  for (const [x,z,height] of [[-.165,.066,.047],[-.186,.047,.033],[.138,-.093,.038]]) {
    const y = postboxGround(x,z);
    rod(stamp, '#71834d', [x,y,z], [x-.005,y+height,z], .004);
    stamp(oval, '#96839e', [x-.005,y+height,z], [.009,.012,.008]);
    stamp(oval, '#b2a0b7', [x-.006,y+height+.007,z], [.006,.007,.006]);
  }

  rod(stamp, oak, [-.216,.639,.076],[-.216,.639,.200], .029);
  stamp(oval, endGrain, [-.216,.639,.202], [.015,.015,.006]);
  for (const z of [.105,.180]) {
    stamp(pipe([[-.214,.656,z],[-.231,.646,z],[-.234,.628,z],[-.225,.597,z]],.0034), '#bca171', origin, [1,1,1]);
  }
  envelope(stamp, [-.230,.545,.141], .113,.137,-Math.PI/2,-.08);
}

function pigeon(stamp) {
  const heading = -.34;
  const base = new Vector3(0,roofHeight(.978,-.098)+.029,-.098);
  const parts = new Map();
  // Components stay in a shared local frame so feet, feathers and beak follow the perch.
  function feather(geometry, tone, position, size, rotation = origin) {
    const vertex = geometry.clone().scale(...size).rotateX(rotation[0]).rotateY(rotation[1]).rotateZ(rotation[2]).translate(...position);
    if (!parts.has(tone)) parts.set(tone, []);
    parts.get(tone).push(vertex);
  }
  feather(oval, '#828b91', [0,.043,-.004], [.033,.030,.053], [.20,0,0]);
  feather(oval, '#98a0a2', [0,.047,.020], [.028,.028,.027], [.25,0,0]);
  feather(oval, '#72898b', [0,.066,.025], [.022,.028,.021], [-.16,0,0]);
  feather(oval, '#637577', [0,.069,.033], [.015,.016,.013], [-.16,0,0]);
  feather(oval, '#6b767e', [0,.092,.035], [.021,.021,.022]);
  feather(oval, '#50585b', [0,.088,.058], [.008,.005,.012]);
  feather(oval, '#abb1a9', [0,.092,.052], [.007,.005,.005]);
  for (const side of [-1,1]) {
    feather(oval, '#87939b', [side*.023,.048,-.014], [.014,.020,.041], [.12,-side*.085,side*.25]);
    for (const [z,y] of [[-.023,.044],[-.039,.043]]) {
      feather(oval, '#505f6c', [side*.033,y,z], [.0035,.014,.005], [-.37,0,side*.26]);
    }
    feather(oval, '#586574', [side*.009,.038,-.059], [.011,.007,.032], [.26,-side*.08,0]);
    feather(oval, '#bb8957', [side*.017,.095,.045], [.0038,.0041,.004]);
    feather(oval, '#342e2a', [side*.019,.095,.046], [.0026,.0028,.0025]);
    const x = side * .012;
    feather(pipe([[x,.030,.008],[x,.011,.010],[x,.003,.013]],.0028,5), '#a87970', origin, [1,1,1]);
    for (const toe of [-1,0,1]) {
      feather(pipe([[x,.004,.011],[x+toe*.006,.000,.019],[x+toe*.008,.001,.023]],.0015,4), '#a87970', origin, [1,1,1]);
    }
  }
  for (const [tone, pieces] of parts) {
    stamp(mergeGeometries(pieces), tone, base.toArray(), [.81,.81,.81], [0,heading,0], plain);
  }
}

export function buildPostbox(stamp) {
  // Bake custom pieces together by finish while leaving the shared scenery primitives instanced.
  const pieces = new Map();
  const pigment = new Color();
  const orientation = new Euler();
  function add(shape, tone, position, size, rotation = origin, finish = timber) {
    if (typeof shape === 'string') {
      stamp(shape, tone, position, size, rotation);
      return;
    }
    const geometry = shape.clone().scale(...size).applyQuaternion(
      new Quaternion().setFromEuler(orientation.set(...rotation)),
    ).translate(...position);
    if (!geometry.hasAttribute('color')) {
      const tint = pigment.set(tone);
      const colors = new Float32Array(geometry.getAttribute('position').count * 3);
      for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
      geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    }
    if (!pieces.has(finish)) pieces.set(finish, []);
    pieces.get(finish).push(geometry.index ? geometry : mergeVertices(geometry));
  }
  timberPost(add);
  housing(add);
  roof(add);
  parcels(add);
  pigeon(add);
  for (const [finish, geometry] of pieces) {
    stamp(mergeGeometries(geometry), '#ffffff', origin, [1,1,1], origin, finish);
  }
}
