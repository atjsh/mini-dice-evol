// What the player can see: the stage camera of Scene3D, and the cup's inside.
import type { Vec3 } from "../src/dice/math.ts";

const CAMERA: Vec3 = [0, 7.6, 6.4];
const TARGET: Vec3 = [0, 0, 0.5];
const HALF_FOV = 19; // degrees, vertical (fov 38)
const HALF_WIDE = 40; // degrees, horizontal, for the widest stage

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const FORWARD = norm(sub(TARGET, CAMERA));
// Screen up: the world's up with its forward part removed.
const UP: Vec3 = norm([
  -FORWARD[1] * FORWARD[0],
  1 - FORWARD[1] * FORWARD[1],
  -FORWARD[1] * FORWARD[2],
]);
const RIGHT: Vec3 = [1, 0, 0];

/** True when a point is within the camera's view (with a die's size as margin). */
export function onScreen(p: Vec3, margin = 0.8): boolean {
  const v = sub(p, CAMERA);
  const f = dot(v, FORWARD);
  if (f <= 0) return false;
  const up = Math.abs(dot(v, UP)) - margin;
  const side = Math.abs(dot(v, RIGHT)) - margin;
  return (
    Math.atan2(up, f) * (180 / Math.PI) < HALF_FOV &&
    Math.atan2(side, f) * (180 / Math.PI) < HALF_WIDE
  );
}

/** The cup's inner radius at a height above its mouth (Scene3D's lathe profile). */
export function cupInner(h: number): number {
  const y = Math.min(1.92, Math.max(0, h));
  return 1.74 - (y / 1.9) * 0.27;
}
