import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, ShapeUtils, Vector2 } from 'three';

const paper = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
export const skinTone = '#d6a17c';
const darkHair = '#24201e';
const jacket = '#28292d';
const shirt = '#f4efe4';

function paperDetails(parent) {
  const positions = [];
  const colors = [];
  const ink = new Color();

  function triangle(a, b, c, tone) {
    positions.push(...a, ...b, ...c);
    ink.set(tone);
    for (let i = 0; i < 3; i++) ink.toArray(colors, colors.length);
  }

  function facet(points, tone) {
    for (let i = 1; i < points.length - 1; i++) triangle(points[0], points[i], points[i + 1], tone);
  }

  function plate(points, z, tone, back = false) {
    const shape = points.map(([x, y]) => new Vector2(x, y));
    const vertices = points.map(([x, y]) => [x, y, z]);
    for (const [a, b, c] of ShapeUtils.triangulateShape(shape, [])) {
      const cross = (vertices[b][0] - vertices[a][0]) * (vertices[c][1] - vertices[a][1])
        - (vertices[b][1] - vertices[a][1]) * (vertices[c][0] - vertices[a][0]);
      if ((cross < 0) === back) triangle(vertices[a], vertices[b], vertices[c], tone);
      else triangle(vertices[a], vertices[c], vertices[b], tone);
    }
  }

  function disc(x, y, z, width, height, tone) {
    const outline = Array.from({ length: 8 }, (_, i) => {
      const a = i * Math.PI / 4;
      return [x + width * Math.cos(a), y + height * Math.sin(a), z];
    });
    facet(outline, tone);
  }

  function add() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    parent.add(new Mesh(geometry, paper));
  }

  return { facet, plate, disc, add };
}

function ring(y, halfWidth, front, back, bevel) {
  return [
    [-halfWidth + bevel, y, front], [halfWidth - bevel, y, front],
    [halfWidth, y, front - bevel], [halfWidth, y, back + bevel],
    [halfWidth - bevel, y, back], [-halfWidth + bevel, y, back],
    [-halfWidth, y, back + bevel], [-halfWidth, y, front - bevel],
  ];
}

function connect(facet, bottom, top, color) {
  for (let i = 0; i < bottom.length; i++) {
    const next = (i + 1) % bottom.length;
    facet([bottom[i], bottom[next], top[next], top[i]], color(i));
  }
}

const faceProfile = [
  [-.092, .066, .080, -.062, .016],
  [-.079, .084, .096, -.078, .015],
  [-.052, .102, .101, -.092, .019],
  [-.014, .109, .101, -.097, .025],
  [.034, .109, .101, -.097, .021],
  [.070, .101, .097, -.090, .017],
];

function addSkin(facet) {
  const rows = faceProfile.map(profile => ring(...profile));
  for (let i = 0; i < rows.length - 1; i++) {
    connect(facet, rows[i], rows[i + 1], side => {
      if (side === 0) return i === 0 ? '#c79575' : i === 1 ? '#d3a07d' : skinTone;
      if (side === 1 || side === 7) return i <= 1 ? '#c79778' : '#d19d79';
      return i < 2 ? '#c79371' : skinTone;
    });
  }
  facet([...rows[0]].reverse(), '#ba896d');
  facet(rows.at(-1), skinTone);

  for (const side of [-1, 1]) {
    const rim = [
      [side * .103, -.043, .041], [side * .112, -.036, .047], [side * .116, -.016, .045],
      [side * .115, -.004, .036], [side * .107, .002, .024], [side * .103, -.023, .020],
    ];
    const inset = [side * .116, -.019, .035];
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i];
      const b = rim[(i + 1) % rim.length];
      const pair = [a, b, inset];
      facet(side === 1 ? pair.reverse() : pair, i === 5 ? '#c38469' : '#ce9476');
      const edge = [a, b, [side * .101, b[1], b[2]], [side * .101, a[1], a[2]]];
      facet(side === -1 ? edge.reverse() : edge, '#ce9476');
    }
  }
}

function addFeatures({ plate, facet, disc }) {
  for (const side of [-1, 1]) {
    const mirror = points => points.map(([x, y]) => [side * x, y]);
    const eye = side * .047;
    plate(mirror([[.023,.003],[.033,.014],[.052,.017],[.070,.012],[.080,.004],
      [.065,-.004],[.040,-.005]]), .1018, '#b78064');
    plate(mirror([[.025,.004],[.036,.012],[.053,.013],[.069,.010],[.075,.004],
      [.064,-.002],[.047,-.003],[.034,-.001]]), .1025, '#ead5bf');
    disc(eye, .0048, .1033, .0102, .009, '#503326');
    disc(eye, .0054, .1040, .0055, .006, '#292022');
    disc(eye - .0028, .0084, .1044, .0015, .0013, '#edd6b8');
    plate(mirror([[.023,.004],[.031,.012],[.045,.016],[.058,.015],[.072,.011],[.080,.005],
      [.070,.008],[.058,.011],[.043,.012],[.033,.009]]), .1048, '#4e332c');

    const height = side === -1 ? .002 : 0;
    const brow = [[.015,.024],[.017,.039],[.037,.044],[.060,.043],[.076,.037],[.087,.026],
      [.074,.030],[.055,.033],[.035,.027]];
    plate(mirror(brow.map(([x,y]) => [x,y+height])), .1032, '#30241f');
    plate(mirror([[.018,.036+height],[.039,.044+height],[.061,.042+height],
      [.041,.041+height],[.025,.037+height]]), .1036, '#3d2e25');
  }

  const noseRows = [
    [[-.010,.024,.101],[0,.022,.103],[.010,.024,.101]],
    [[-.012,.004,.101],[0,.006,.109],[.012,.004,.101]],
    [[-.018,-.027,.102],[-.007,-.025,.113],[.009,-.025,.113],[.018,-.027,.102]],
    [[-.014,-.038,.101],[-.007,-.037,.108],[.007,-.037,.108],[.014,-.038,.101]],
  ];
  facet([noseRows[0][0], noseRows[1][0], noseRows[1][1], noseRows[0][1]], '#d9a37c');
  facet([noseRows[0][1], noseRows[1][1], noseRows[1][2], noseRows[0][2]], '#cd9471');
  facet([noseRows[1][0], noseRows[2][0], noseRows[2][1], noseRows[1][1]], '#d39a74');
  facet([noseRows[1][1], noseRows[2][1], noseRows[2][2]], '#e1af88');
  facet([noseRows[1][1], noseRows[2][2], noseRows[2][3], noseRows[1][2]], '#c9916e');
  for (let i = 0; i < 3; i++) {
    facet([noseRows[2][i], noseRows[3][i], noseRows[3][i + 1], noseRows[2][i + 1]],
      i === 1 ? '#c58b68' : '#bc8064');
  }
  plate([[-.015,-.035],[-.008,-.033],[-.006,-.035],[-.009,-.037]], .105, '#9e6955');
  plate([[.006,-.035],[.009,-.033],[.015,-.035],[.010,-.037]], .105, '#9e6955');

  plate([[-.032,-.056],[-.018,-.051],[-.008,-.050],[0,-.052],[.011,-.050],[.023,-.052],[.033,-.057],
    [.020,-.060],[.004,-.061],[-.016,-.060]], .1018, '#a76b5b');
  plate([[-.032,-.057],[-.016,-.059],[.005,-.061],[.021,-.059],[.033,-.057],[.024,-.064],
    [.010,-.068],[-.011,-.068],[-.025,-.064]], .1021, '#bd7d6b');
  plate([[-.032,-.056],[-.017,-.057],[0,-.058],[.013,-.057],[.033,-.057],[.016,-.060],
    [-.007,-.061],[-.022,-.059]], .1027, '#865146');

  // Keep the stubble flush with the cheek and jaw bevels so it shares their shading.
  for (let i = 0; i < 53; i++) {
    const x = ((i * 37 % 97) / 96 - .5) * .157;
    const y = -.050 - (i * 53 % 83) / 82 * .037;
    if (y > -.072 && Math.abs(x) < .036) continue;
    const row = faceProfile.findIndex(([height]) => height >= y);
    const a = faceProfile[row - 1];
    const b = faceProfile[row];
    const t = (y - a[0]) / (b[0] - a[0]);
    const flat = a[1] - a[4] + (b[1] - b[4] - a[1] + a[4]) * t;
    if (Math.abs(x) > flat - .003) continue;
    const size = .00066 + (i % 5) * .000060;
    const fleck = Array.from({ length: 5 }, (_, index) => {
      const angle = index * Math.PI * 2 / 5;
      const height = y + Math.sin(angle) * size;
      const depth = a[2] + (b[2] - a[2]) * (height - a[0]) / (b[0] - a[0]);
      return [x + Math.cos(angle) * size, height, depth + .00045];
    });
    facet(fleck, i % 4 === 0 ? '#b6896f' : '#c19276');
  }
}

const hairline = [
  [-.085,.044,.103],[-.053,.059,.103],[.005,.061,.104],[.061,.052,.103],[.089,.034,.102],
  [.112,.012,.085],[.106,-.016,.068],[.114,.001,.025],[.113,.001,-.043],[.111,-.006,-.084],
  [.087,-.015,-.1005],[.046,-.025,-.1005],[0,-.029,-.1005],[-.046,-.024,-.1005],[-.087,-.014,-.1005],
  [-.111,-.005,-.084],[-.114,.002,-.043],[-.114,.002,.024],[-.106,-.015,.068],[-.111,.018,.086],
];

const leftSweep = [
  [[.005,.064,.104],[-.024,.072,.106],[-.055,.067,.105],[-.084,.054,.100],[-.108,.027,.080]],
  [[.004,.085,.082],[-.019,.095,.088],[-.053,.094,.086],[-.086,.082,.078],[-.115,.052,.063]],
  [[.005,.091,.047],[-.024,.101,.053],[-.056,.097,.051],[-.093,.091,.046],[-.117,.057,.033]],
  [[.006,.090,.010],[-.025,.098,.010],[-.058,.097,.005],[-.092,.081,.002],[-.114,.053,-.005]],
  [[.002,.084,-.031],[-.034,.089,-.034],[-.068,.087,-.037],[-.094,.073,-.043],[-.108,.044,-.048]],
  [[.000,.076,-.070],[-.039,.086,-.075],[-.065,.079,-.075],[-.086,.060,-.079],[-.095,.039,-.079]],
];
const rightSweep = [
  [[.012,.063,.104],[.041,.067,.105],[.066,.061,.103],[.088,.045,.097],[.110,.018,.076]],
  [[.012,.083,.079],[.038,.093,.086],[.067,.088,.085],[.096,.073,.076],[.115,.044,.055]],
  [[.012,.089,.045],[.039,.098,.052],[.072,.092,.045],[.101,.078,.039],[.117,.056,.023]],
  [[.013,.089,.008],[.046,.096,.012],[.078,.088,.001],[.102,.073,-.009],[.115,.048,-.021]],
  [[.007,.084,-.031],[.041,.092,-.035],[.075,.083,-.044],[.099,.064,-.051],[.108,.039,-.054]],
  [[.001,.076,-.070],[.037,.086,-.073],[.067,.080,-.079],[.088,.061,-.083],[.096,.036,-.081]],
];

function addHair(facet) {
  const shoulder = hairline.map(([x,,z], i) => [x * 1.013, .075, i < 5 ? z - .002 : z]);
  const taper = hairline.map(([x,y,z], i) => [
    (x + shoulder[i][0]) / 2, y + (.075 - y) * .45, (z + shoulder[i][2]) / 2,
  ]);
  const crown = hairline.map(([x,,z]) => [x * .82, .085 - Math.max(0, -z - .030) * .06, z * .85]);
  connect(facet, hairline, taper, i => i >= 7 && i <= 16 ? '#302823' : darkHair);
  connect(facet, taper, shoulder, i => i % 2 ? '#302824' : '#2a2421');
  connect(facet, shoulder, crown, i => i % 2 ? '#322a25' : '#2d2623');
  facet(crown, '#2e2724');

  for (const [side, rows] of [[-1, leftSweep], [1, rightSweep]]) {
    for (let row = 0; row < rows.length - 1; row++) {
      const current = rows[row];
      const next = rows[row + 1];
      for (let column = 0; column < current.length - 1; column++) {
        const quad = [current[column], current[column + 1], next[column + 1], next[column]];
        const bands = row < 2 ? ['#302824','#39302a','#342b26','#2a2320'] : ['#302824','#342c27','#302824','#27211f'];
        facet(side === 1 ? quad : quad.reverse(), bands[column]);
      }
    }
    const fringe = rows[0];
    const roots = fringe.map(([x,y,z], i) => [x * .985, y - (i === 0 ? .004 : .011), z - .012]);
    for (let i = 0; i < fringe.length - 1; i++) {
      const fold = [roots[i], roots[i + 1], fringe[i + 1], fringe[i]];
      facet(side === 1 ? fold : fold.reverse(), i % 2 ? '#2c2421' : '#2b2220');
    }
  }
}

export function addPortrait(head) {
  const details = paperDetails(head);
  addSkin(details.facet);
  addFeatures(details);
  addHair(details.facet);
  details.add();
}

export function addJacketDetails(pelvis) {
  const { plate, disc, add } = paperDetails(pelvis);
  plate([[-.055,.163],[.055,.163],[.026,.104],[.003,.073],[-.026,.103]], .068, shirt);
  for (const side of [-1, 1]) {
    const mirror = points => points.map(([x, y]) => [side * x,y]);
    plate(mirror([[0,.146],[.024,.166],[.048,.161],[.035,.134],[.011,.143]]), .070, '#e4dfd8');
    plate(mirror([[.045,.163],[.080,.151],[.074,.129],[.061,.132],[.071,.115],[.012,.071],[.026,.118]]),
      .072, side === -1 ? '#3c3b41' : '#34353a');
    plate(mirror([[.045,.160],[.048,.159],[.027,.118],[.012,.071],[.017,.078]]), .073, '#53535a');
  }
  plate([[-.014,.148],[.013,.148],[.009,.133],[-.010,.132]], .075, '#242429');
  plate([[-.008,.135],[.008,.135],[.011,.089],[.001,.077],[-.011,.087]], .074, '#222328');
  plate([[.052,.109],[.092,.112],[.092,.116],[.053,.114]], .069, '#3e4045');
  plate([[-.090,.046],[-.046,.045],[-.046,.042],[-.089,.042]], .069, '#3a3b3f');
  plate([[.041,.045],[.089,.046],[.088,.042],[.041,.041]], .069, '#36373d');
  plate([[-.003,.073],[.001,.071],[.001,.007],[-.003,.007]], .069, '#1d1e22');
  for (const y of [.064,.039]) {
    disc(.009,y,.071,.0043,.0043,'#1c1d20');
    disc(.008,y+.001,.072,.0016,.0012,'#57575a');
  }
  plate([[-.002,.153],[.003,.153],[.003,.008],[-.002,.008]], -.0676, '#222328', true);
  plate([[-.002,.047],[.004,.045],[.011,.008],[-.002,.008]], -.0681, '#37383e', true);
  plate([[-.050,.163],[.050,.163],[.046,.151],[-.046,.151]], -.0683, jacket, true);
  add();
}
