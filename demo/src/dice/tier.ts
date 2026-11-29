// Device tiers (MD-0010). Hints choose the starting tier; the first throw's measured frame
// time may only lower it.

export type Tier = 0 | 1 | 2 | 3;

export interface TierSpec {
  dprCap: number;
  antialias: boolean;
  particles: number;
  /** Frame budget in ms for JS + GPU. */
  budget: number;
}

export const TIERS: Record<Exclude<Tier, 0>, TierSpec> = {
  1: {
    dprCap: 1.25,
    antialias: false,
    particles: 20,
    budget: 33,
  },
  2: {
    dprCap: 2,
    antialias: true,
    particles: 60,
    budget: 16,
  },
  3: {
    dprCap: 2.5,
    antialias: true,
    particles: 140,
    budget: 16,
  },
};

interface NavigatorHints extends Navigator {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

export interface Detected {
  tier: Tier;
  reason: string;
}

export function detectTier(reducedMotion: boolean): Detected {
  if (reducedMotion) return { tier: 0, reason: "reduced motion" };
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2");
  if (!gl) return { tier: 0, reason: "no WebGL2" };
  const nav = navigator as NavigatorHints;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const renderer = info
    ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
    : "";
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  if (nav.connection?.saveData) return { tier: 1, reason: "Save-Data" };
  if ((nav.deviceMemory ?? 8) <= 2 || nav.hardwareConcurrency <= 4)
    return { tier: 1, reason: "low memory or cores" };
  if (
    /Mali-(4|T|G3|G5)|Adreno \(TM\) (3|4|50)|PowerVR|SwiftShader|llvmpipe/i.test(
      renderer,
    )
  )
    return { tier: 1, reason: "low-end GPU" };
  if (/Apple M\d|RTX|Radeon RX|Apple GPU/i.test(renderer))
    return { tier: 3, reason: "strong GPU" };
  return { tier: 2, reason: "default" };
}
