import { TRAY_RADIUS } from "../effect.ts";
import type { Vec3 } from "../math.ts";

/**
 * A die's contact shadow on the felt. Dense and tight while the die touches; higher up it
 * spreads (a wider penumbra) and fades, gone by 7 units up. It also fades with the die, so it
 * never pops. `size` is its width; `alpha` its strength, 0–1.
 */
export function blobShadow(
  pos: Vec3,
  opacity: number,
  scale: number,
): { x: number; z: number; size: number; alpha: number } {
  const h = Math.max(0, pos[1] - 0.5);
  // Only on the felt: it fades out over the last half unit before the rim.
  const onFelt = Math.min(
    1,
    Math.max(0, (TRAY_RADIUS - Math.hypot(pos[0], pos[2])) / 0.5),
  );
  const alpha =
    (Math.min(1, Math.max(0, (7 - h) / 3)) *
      Math.min(1, Math.max(0, opacity)) *
      onFelt) /
    (1 + h * 0.45);
  return { x: pos[0], z: pos[2], size: 1.9 * scale * (1 + 0.12 * h), alpha };
}
