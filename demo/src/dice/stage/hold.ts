import type { Quat, Vec3 } from "../math.ts";

/**
 * Grab & Drop's live state, shared by the gesture handler (writes the pointer) and the
 * renderer (moves the held dice on a spring and measures them). Plain mutable data, read
 * every frame without React.
 */
export interface HoldState {
  active: boolean;
  /** Pointer in normalized device coordinates, −1 to 1. */
  ndc: [number, number];
  /** Where each held die is now, in scene units (null before the first frame). */
  at: [Vec3, Vec3] | null;
  /** How fast each held die moves, units per second: what it is let go with. */
  vel: [Vec3, Vec3];
  /** How each held die is turned (leaning into the motion). */
  rot: [Quat, Quat] | null;
  /** When the spring was last stepped (ms); 0 to start from where the dice lie. */
  last: number;
}

export function createHold(): HoldState {
  return {
    active: false,
    ndc: [0, 0],
    at: null,
    vel: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    rot: null,
    last: 0,
  };
}

/** Height of the plane the held dice float on. */
export const HOLD_Y = 2.2;
