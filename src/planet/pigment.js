import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MathUtils, RepeatWrapping } from 'three';

function pigmentAt(x, y, z) {
  const value = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801) ^ Math.imul(z, 2798796415);
  return (Math.imul(value ^ (value >>> 13), 1274126177) >>> 0) / 4294967295;
}

export function paintWash(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = MathUtils.smoothstep(x - ix, 0, 1);
  const fy = MathUtils.smoothstep(y - iy, 0, 1);
  const fz = MathUtils.smoothstep(z - iz, 0, 1);
  const row = (y, z) => MathUtils.lerp(pigmentAt(ix, y, z), pigmentAt(ix + 1, y, z), fx);
  const layer = z => MathUtils.lerp(row(iy, z), row(iy + 1, z), fy);
  return MathUtils.lerp(layer(iz), layer(iz + 1), fz);
}

let brushSwatch;

export function brushTexture() {
  if (brushSwatch) return brushSwatch;

  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 113;
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const strokes = Array.from({ length: 23 }, () => {
    const angle = 0.29 + random() * 0.50;
    return {
      x: random(), y: random(), length: 0.075 + random() * 0.15, width: 0.019 + random() * 0.039,
      cos: Math.cos(angle), sin: Math.sin(angle), pigment: (0.025 + random() * 0.115) * (random() > 0.24 ? 1 : -0.45),
    };
  });

  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      let tone = 0.978;
      for (const stroke of strokes) {
        const x = MathUtils.euclideanModulo(column / size - stroke.x + 0.5, 1) - 0.5;
        const y = MathUtils.euclideanModulo(row / size - stroke.y + 0.5, 1) - 0.5;
        const along = (x * stroke.cos + y * stroke.sin) / stroke.length;
        const across = (-x * stroke.sin + y * stroke.cos) / stroke.width;
        const edge = along * along + (across + 0.16 * Math.sin(along * 4)) ** 2;
        tone -= stroke.pigment * (1 - MathUtils.smoothstep(edge, 0.13, 1));
      }
      const offset = (row * size + column) * 4;
      const value = Math.round(MathUtils.clamp(tone, 0.78, 1) * 255);
      pixels.fill(value, offset, offset + 3);
      pixels[offset + 3] = 255;
    }
  }

  brushSwatch = new DataTexture(pixels, size, size);
  brushSwatch.wrapS = brushSwatch.wrapT = RepeatWrapping;
  brushSwatch.magFilter = LinearFilter;
  brushSwatch.minFilter = LinearMipmapLinearFilter;
  brushSwatch.generateMipmaps = true;
  brushSwatch.needsUpdate = true;
  return brushSwatch;
}
