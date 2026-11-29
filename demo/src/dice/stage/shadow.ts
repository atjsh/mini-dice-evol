import { TRAY_RADIUS, type PlayBounds } from "../effect.ts";
import type { Vec3 } from "../math.ts";

/**
 * A die's contact shadow. Dense and tight while the die touches; higher up it spreads (a
 * wider penumbra) and fades, gone by 7 units up. In circular tray mode it fades at the rim;
 * in rectangular chat-overlay mode it casts a subtle directional offset matching the top-left
 * studio matcap light so height above the chat bubbles reads clearly.
 */
export function blobShadow(
  pos: Vec3,
  opacity: number,
  scale: number,
  bounds?: PlayBounds,
): { x: number; z: number; size: number; alpha: number } {
  const h = Math.max(0, pos[1] - 0.5);
  let onSurface: number;
  let dx = 0;
  let dz = 0;
  if (bounds?.kind === "rect") {
    dx = h * 0.14;
    dz = h * 0.18;
    const sx = pos[0] + dx;
    const sz = pos[2] + dz;
    const margin = Math.min(
      sx - bounds.minX,
      bounds.maxX - sx,
      sz - bounds.minZ,
      bounds.maxZ - sz,
    );
    onSurface = Math.min(1, Math.max(0, (margin + 0.6) / 0.6));
  } else {
    const r = bounds?.radius ?? TRAY_RADIUS;
    onSurface = Math.min(
      1,
      Math.max(0, (r - Math.hypot(pos[0], pos[2])) / 0.5),
    );
  }
  const alpha =
    (Math.min(1, Math.max(0, (7 - h) / 3)) *
      Math.min(1, Math.max(0, opacity)) *
      onSurface) /
    (1 + h * 0.45);
  return {
    x: pos[0] + dx,
    z: pos[2] + dz,
    size: 1.9 * scale * (1 + 0.12 * h),
    alpha,
  };
}
