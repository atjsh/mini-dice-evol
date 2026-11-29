import {
  axisAngle,
  IDENTITY,
  mul,
  rotate,
  type Quat,
  type Vec3,
} from "./math.ts";

export type Face = 1 | 2 | 3 | 4 | 5 | 6;
export const FACES: readonly Face[] = [1, 2, 3, 4, 5, 6];

/** Where each face points in the die's own frame. Opposite faces add up to 7. */
export const FACE_NORMAL: Record<Face, Vec3> = {
  1: [0, 1, 0],
  6: [0, -1, 0],
  2: [0, 0, 1],
  5: [0, 0, -1],
  3: [1, 0, 0],
  4: [-1, 0, 0],
};

/** The rotation that turns `face` to point up. One of four per face; the yaw picks which. */
const TO_TOP: Record<Face, Quat> = {
  1: IDENTITY,
  6: axisAngle([1, 0, 0], Math.PI),
  2: axisAngle([1, 0, 0], -Math.PI / 2),
  5: axisAngle([1, 0, 0], Math.PI / 2),
  3: axisAngle([0, 0, 1], Math.PI / 2),
  4: axisAngle([0, 0, 1], -Math.PI / 2),
};

/**
 * One of the cube's 24 orientations: `face` up, turned `quarterTurns` × 90° about the vertical.
 * This is the steering rotation S in MD-0010; the rendered die is outer(t) · S.
 */
export function orientationFor(face: Face, quarterTurns = 0): Quat {
  return mul(axisAngle([0, 1, 0], (quarterTurns * Math.PI) / 2), TO_TOP[face]);
}

/** The face that points most nearly up under `q`. */
export function topFace(q: Quat): Face {
  let best: Face = 1;
  let bestY = -Infinity;
  for (const face of [1, 2, 3, 4, 5, 6] as const) {
    const y = rotate(q, FACE_NORMAL[face])[1];
    if (y > bestY) {
      bestY = y;
      best = face;
    }
  }
  return best;
}
