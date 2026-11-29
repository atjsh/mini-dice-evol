import type { Vec3 } from "../math.ts";

/**
 * A die's blob shadow on the felt: smaller and fainter with height, gone by 9 units up, and
 * fading with the die, so it never pops. Returns where it is and how big (0 = none).
 */
export function blobShadow(
  pos: Vec3,
  opacity: number,
  scale: number,
): { x: number; z: number; size: number } {
  const h = Math.max(0, pos[1] - 0.5);
  const fade =
    (Math.min(1, Math.max(0, (9 - h) / 4)) *
      Math.min(1, Math.max(0, opacity))) /
    (1 + h * 0.5);
  return { x: pos[0], z: pos[2], size: fade * 1.5 * scale };
}
