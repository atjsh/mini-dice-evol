// A stand-in for Intake and Seoul. The roll's faces are decided here, "server side", and reach
// the dice only after the configured delay, as an opened ticket would (MD-0005).

import type { Face } from "../dice/faces.ts";
import { rng } from "../dice/random.ts";

export interface RollReply {
  faces: [Face, Face];
}

export function requestRoll(
  seed: number,
  latency: number | "fail",
  forced: [Face, Face] | null,
): Promise<RollReply> {
  const r = rng(seed);
  const faces: [Face, Face] = forced ?? [
    (1 + Math.floor(r() * 6)) as Face,
    (1 + Math.floor(r() * 6)) as Face,
  ];
  return new Promise((resolve, reject) => {
    if (latency === "fail")
      setTimeout(() => reject(new Error("unavailable")), 900);
    else setTimeout(() => resolve({ faces }), latency);
  });
}

/** Seoul answering something that needs shared state: a toll, a pool, a draw. */
export function askSeoul<T>(value: T, delay: number): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), delay));
}
