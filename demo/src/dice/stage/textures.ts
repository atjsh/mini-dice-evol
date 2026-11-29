import { CanvasTexture, SRGBColorSpace } from "three";

import { FACES } from "../faces.ts";

const PIPS: Record<number, [number, number][]> = {
  1: [[0.5, 0.5]],
  2: [
    [0.27, 0.27],
    [0.73, 0.73],
  ],
  3: [
    [0.27, 0.27],
    [0.5, 0.5],
    [0.73, 0.73],
  ],
  4: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  5: [
    [0.27, 0.27],
    [0.73, 0.27],
    [0.5, 0.5],
    [0.27, 0.73],
    [0.73, 0.73],
  ],
  6: [
    [0.27, 0.25],
    [0.73, 0.25],
    [0.27, 0.5],
    [0.73, 0.5],
    [0.27, 0.75],
    [0.73, 0.75],
  ],
};

/**
 * One 3×2 atlas holding all six faces, so both dice draw with one material in one call.
 * Cell order follows BoxGeometry's face groups: +X, −X, +Y, −Y, +Z, −Z → 3, 4, 1, 6, 2, 5.
 */
export const ATLAS_ORDER = [3, 4, 1, 6, 2, 5] as const;

export function dieAtlas(size = 256): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = size * 3;
  c.height = size * 2;
  const g = c.getContext("2d")!;
  ATLAS_ORDER.forEach((face, i) => {
    const x = (i % 3) * size;
    const y = Math.floor(i / 3) * size;
    // Warm ivory, slightly darker towards the edges where the rounding turns away.
    const grad = g.createRadialGradient(
      x + size * 0.45,
      y + size * 0.42,
      size * 0.1,
      x + size / 2,
      y + size / 2,
      size * 0.75,
    );
    grad.addColorStop(0, "#fffdf7");
    grad.addColorStop(1, "#efe7d8");
    g.fillStyle = grad;
    g.fillRect(x, y, size, size);
    const red = face === 1;
    for (const [px, py] of PIPS[face]!) {
      const cx = x + px * size;
      const cy = y + py * size;
      const r = size * (red ? 0.12 : 0.085);
      // Rotation-invariant cavity shading: deeper in the centre of the hollow, letting the
      // 3D normal map and matcap supply the directional highlight consistently at any yaw.
      const pip = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      if (red) {
        pip.addColorStop(0, "#9e1f19");
        pip.addColorStop(0.72, "#bf2c23");
        pip.addColorStop(1, "#ad241d");
      } else {
        pip.addColorStop(0, "#101014");
        pip.addColorStop(0.72, "#1c1c22");
        pip.addColorStop(1, "#15151a");
      }
      g.fillStyle = pip;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();
    }
  });
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  void FACES;
  return tex;
}

const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
};

/**
 * Tangent-space normal map for the die atlas: flat (0, 0, 1) across the ivory, with concave
 * spherical-cap normals strictly inside each pip's painted radius so grazing side faces never
 * bleed bright highlights onto the surrounding ivory.
 */
export function dieNormal(size = 256): CanvasTexture {
  const w = size * 3;
  const h = size * 2;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const img = g.createImageData(w, h);
  const data = img.data;
  for (let k = 0; k < data.length; k += 4) {
    data[k] = 128;
    data[k + 1] = 128;
    data[k + 2] = 255;
    data[k + 3] = 255;
  }
  ATLAS_ORDER.forEach((face, i) => {
    const ox = (i % 3) * size;
    const oy = Math.floor(i / 3) * size;
    const red = face === 1;
    for (const [px, py] of PIPS[face]!) {
      const cx = ox + px * size;
      const cy = oy + py * size;
      // Stay strictly inside the painted pip (r) so bilinear filtering and mipmaps never
      // perturb the ivory rim outside the hollow.
      const rInner = size * (red ? 0.12 : 0.085) * 0.96;
      const x0 = Math.max(ox, Math.floor(cx - rInner));
      const x1 = Math.min(ox + size - 1, Math.ceil(cx + rInner));
      const y0 = Math.max(oy, Math.floor(cy - rInner));
      const y1 = Math.min(oy + size - 1, Math.ceil(cy + rInner));
      for (let y = y0; y <= y1; y++) {
        const uy = (y + 0.5 - cy) / rInner;
        for (let x = x0; x <= x1; x++) {
          const ux = (x + 0.5 - cx) / rInner;
          const d = Math.hypot(ux, uy);
          if (d >= 1) continue;
          const edgeFade = 1 - smoothstep(0.82, 1, d);
          // Concave dimple: right wall (+ux) faces left (-nx); bottom wall (+uy in canvas, -v)
          // faces up (+ny in OpenGL tangent space with flipY = true).
          const nx = -ux * 0.72 * edgeFade;
          const ny = uy * 0.72 * edgeFade;
          const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
          const k = (y * w + x) * 4;
          data[k] = Math.round((nx * 0.5 + 0.5) * 255);
          data[k + 1] = Math.round((ny * 0.5 + 0.5) * 255);
          data[k + 2] = Math.round((nz * 0.5 + 0.5) * 255);
        }
      }
    }
  });
  g.putImageData(img, 0, 0);
  const tex = new CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

/** A soft studio matcap in neutral ivory, so the dice look lit without lights. */
export function matcap(size = 128): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(
    size * 0.36,
    size * 0.3,
    size * 0.02,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.3, "#faf6ef");
  grad.addColorStop(0.65, "#e3dbcd");
  grad.addColorStop(0.88, "#b7ac9b");
  grad.addColorStop(1, "#7f7566");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * A die's contact shadow: a soft rounded square, dense where the face meets the felt. The
 * renderer turns it with the die and spreads and fades it with height.
 */
export function shadowTex(size = 128): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const side = size * 0.56;
  const off = size * 4;
  // Drawn off-canvas; only its blurred shadow lands on the canvas.
  g.shadowColor = "rgba(0,0,0,0.9)";
  g.shadowBlur = size * 0.1;
  g.shadowOffsetX = off;
  g.fillStyle = "#000";
  g.beginPath();
  g.roundRect(
    (size - side) / 2 - off,
    (size - side) / 2,
    side,
    side,
    size * 0.12,
  );
  g.fill();
  return new CanvasTexture(c);
}

/** Dealer felt: a fine fibre noise and a vignette towards the rim. */
export function feltTex(color: string, size = 512): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  let seed = 7;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let k = 0; k < img.data.length; k += 4) {
    const n = (rand() - 0.5) * 14;
    img.data[k] = Math.max(0, Math.min(255, img.data[k]! + n));
    img.data[k + 1] = Math.max(0, Math.min(255, img.data[k + 1]! + n));
    img.data[k + 2] = Math.max(0, Math.min(255, img.data[k + 2]! + n));
  }
  g.putImageData(img, 0, 0);
  const v = g.createRadialGradient(
    size / 2,
    size / 2,
    size * 0.2,
    size / 2,
    size / 2,
    size / 2,
  );
  v.addColorStop(0, "rgba(255,255,255,0.05)");
  v.addColorStop(0.75, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.45)");
  g.fillStyle = v;
  g.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A rune ring that repeats every quarter turn, so a quarter-turn spin per loop is seamless. */
export function runeRing(size = 512): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const mid = size / 2;
  g.strokeStyle = "#a78bfa";
  g.lineWidth = size * 0.018;
  for (const r of [0.47, 0.38, 0.2]) {
    g.beginPath();
    g.arc(mid, mid, size * r, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = "#c4b5fd";
  g.font = `bold ${size * 0.06}px serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  const glyphs = "ᚠᚢᚦᚨᚱᚲ";
  for (let q = 0; q < 4; q++)
    for (let k = 0; k < 6; k++) {
      const a = ((q * 6 + k) / 24) * Math.PI * 2;
      g.fillText(
        glyphs[k]!,
        mid + Math.cos(a) * size * 0.425,
        mid + Math.sin(a) * size * 0.425,
      );
    }
  for (let q = 0; q < 4; q++) {
    const a = (q / 4) * Math.PI * 2 + Math.PI / 4;
    g.beginPath();
    g.moveTo(mid + Math.cos(a) * size * 0.2, mid + Math.sin(a) * size * 0.2);
    g.lineTo(
      mid + Math.cos(a + Math.PI / 2) * size * 0.2,
      mid + Math.sin(a + Math.PI / 2) * size * 0.2,
    );
    g.stroke();
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
