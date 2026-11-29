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
    const grad = g.createLinearGradient(x, y, x + size, y + size);
    grad.addColorStop(0, "#fffdf8");
    grad.addColorStop(1, "#f3e9da");
    g.fillStyle = grad;
    g.fillRect(x, y, size, size);
    const red = face === 1;
    for (const [px, py] of PIPS[face]!) {
      const r = size * (red ? 0.12 : 0.085);
      // Engraved look: a dark rim and a soft inner shade.
      g.beginPath();
      g.arc(x + px * size, y + py * size, r, 0, Math.PI * 2);
      g.fillStyle = red ? "#e8473c" : "#2a2338";
      g.fill();
      g.beginPath();
      g.arc(
        x + px * size + r * 0.18,
        y + py * size + r * 0.2,
        r * 0.72,
        0,
        Math.PI * 2,
      );
      g.fillStyle = red ? "#ff7a6e" : "#4a4060";
      g.fill();
    }
  });
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  void FACES;
  return tex;
}

/** A soft studio matcap, so the dice look lit without lights or shadows. */
export function matcap(size = 128): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(
    size * 0.38,
    size * 0.32,
    size * 0.05,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.45, "#e9e4f2");
  grad.addColorStop(0.85, "#9d93b3");
  grad.addColorStop(1, "#6f6687");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

export function blob(size = 64): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, "rgba(0,0,0,0.7)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return new CanvasTexture(c);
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
