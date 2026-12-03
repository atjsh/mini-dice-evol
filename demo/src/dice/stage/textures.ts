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

export function dieAtlas(size = 512): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = size * 3;
  c.height = size * 2;
  const g = c.getContext("2d")!;
  ATLAS_ORDER.forEach((face, i) => {
    const x = (i % 3) * size;
    const y = Math.floor(i / 3) * size;
    // Cool pure ceramic white, subtly shaded towards the chamfered edges.
    const grad = g.createRadialGradient(
      x + size * 0.44,
      y + size * 0.4,
      size * 0.08,
      x + size / 2,
      y + size / 2,
      size * 0.76,
    );
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.65, "#fafbfd");
    grad.addColorStop(1, "#eff2f7");
    g.fillStyle = grad;
    g.fillRect(x, y, size, size);

    // Subtle hairline edge framing so faces read crisply on light backgrounds.
    g.strokeStyle = "rgba(15, 23, 42, 0.035)";
    g.lineWidth = Math.max(2, size * 0.012);
    g.strokeRect(
      x + g.lineWidth / 2,
      y + g.lineWidth / 2,
      size - g.lineWidth,
      size - g.lineWidth,
    );

    const red = face === 1;
    for (const [px, py] of PIPS[face]!) {
      const cx = x + px * size;
      const cy = y + py * size;
      const r = size * (red ? 0.12 : 0.085);
      // Precision-milled Apple pip cavity: crisp recessed fill + micro rim shading.
      const pip = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      if (red) {
        pip.addColorStop(0, "#d71f17");
        pip.addColorStop(0.7, "#ff3b30");
        pip.addColorStop(1, "#e53026");
      } else {
        pip.addColorStop(0, "#1d1d1f");
        pip.addColorStop(0.74, "#242426");
        pip.addColorStop(1, "#2c2c2e");
      }
      g.fillStyle = pip;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();

      // Subtle inner top shadow + crisp bottom specular rim for milled depth.
      g.save();
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.clip();
      g.strokeStyle = "rgba(0, 0, 0, 0.18)";
      g.lineWidth = Math.max(1.5, r * 0.12);
      g.beginPath();
      g.arc(cx, cy + r * 0.08, r * 0.98, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
      g.restore();

      g.strokeStyle = "rgba(255, 255, 255, 0.45)";
      g.lineWidth = Math.max(1, r * 0.07);
      g.beginPath();
      g.arc(cx, cy, r + g.lineWidth * 0.4, Math.PI * 0.12, Math.PI * 0.88);
      g.stroke();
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
 * Tangent-space normal map for the die atlas: flat (0, 0, 1) across the ceramic face, with concave
 * spherical-cap normals strictly inside each pip's painted radius so grazing side faces never
 * bleed bright highlights onto the surrounding surface.
 */
export function dieNormal(size = 512): CanvasTexture {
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

/** Cool neutral Apple studio ceramic matcap, tuned per light/dark backdrop. */
export function matcap(
  theme: "light" | "dark" = "dark",
  size = 256,
): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;

  const grad = g.createRadialGradient(
    size * 0.38,
    size * 0.3,
    size * 0.02,
    size / 2,
    size / 2,
    size / 2,
  );
  if (theme === "light") {
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.28, "#ffffff");
    grad.addColorStop(0.52, "#f7f9fc");
    grad.addColorStop(0.76, "#d4dae6");
    grad.addColorStop(0.91, "#aeb7c7");
    grad.addColorStop(1, "#d6dce8");
  } else {
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(0.32, "#ffffff");
    grad.addColorStop(0.56, "#f0f3f8");
    grad.addColorStop(0.8, "#cbd3e1");
    grad.addColorStop(0.93, "#9aa4b8");
    grad.addColorStop(1, "#c0c8d8");
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);

  // Soft overhead studio softbox catchlight (upper-left).
  g.save();
  g.translate(size * 0.35, size * 0.27);
  g.rotate(-0.35);
  const softbox = g.createRadialGradient(0, 0, 0, 0, 0, size * 0.22);
  softbox.addColorStop(0, "rgba(255, 255, 255, 0.92)");
  softbox.addColorStop(0.55, "rgba(255, 255, 255, 0.36)");
  softbox.addColorStop(1, "rgba(255, 255, 255, 0)");
  g.scale(1.25, 0.72);
  g.fillStyle = softbox;
  g.beginPath();
  g.arc(0, 0, size * 0.22, 0, Math.PI * 2);
  g.fill();
  g.restore();

  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/** Draws a rounded-rectangle subpath without `ctx.roundRect` (added in Safari 16.0). */
function roundedRectPath(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  g.beginPath();
  g.moveTo(x + rad, y);
  g.arcTo(x + w, y, x + w, y + h, rad);
  g.arcTo(x + w, y + h, x, y + h, rad);
  g.arcTo(x, y + h, x, y, rad);
  g.arcTo(x, y, x + w, y, rad);
  g.closePath();
}

/**
 * A die's studio contact shadow: a wide soft ambient penumbra paired with a subtle inner
 * contact core so dice feel grounded without looking muddy on Light Mode surfaces.
 */
export function shadowTex(size = 128): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const side = size * 0.54;
  const m = (size - side) / 2;
  const off = size * 4;
  g.fillStyle = "#000";
  g.shadowOffsetX = off;

  // Layer 1: wide soft ambient penumbra.
  g.shadowColor = "rgba(15, 23, 42, 0.42)";
  g.shadowBlur = size * 0.19;
  roundedRectPath(g, m - off, m, side, side, size * 0.14);
  g.fill();

  // Layer 2: subtle tighter contact core.
  const inset = size * 0.06;
  g.shadowColor = "rgba(15, 23, 42, 0.34)";
  g.shadowBlur = size * 0.08;
  roundedRectPath(
    g,
    m + inset - off,
    m + inset,
    side - inset * 2,
    side - inset * 2,
    size * 0.1,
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
