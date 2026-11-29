import type { Vec3 } from "../math.ts";

/**
 * Grab & Drop's live state, shared by the gesture handler (writes the pointer) and the
 * renderer (projects it into the scene and measures the release velocity). Plain mutable
 * data, read every frame without React.
 */
export interface HoldState {
  active: boolean;
  /** Pointer in normalized device coordinates, −1 to 1. */
  ndc: [number, number];
  /** Where each die is held now, in scene units. */
  at: [Vec3, Vec3] | null;
  /** Velocity of the held dice over the last 100 ms, in units per second. */
  vel: Vec3;
  samples: { t: number; p: Vec3 }[];
}

export function createHold(): HoldState {
  return { active: false, ndc: [0, 0], at: null, vel: [0, 0, 0], samples: [] };
}

/** Height of the plane the held dice float on. */
export const HOLD_Y = 2.2;
