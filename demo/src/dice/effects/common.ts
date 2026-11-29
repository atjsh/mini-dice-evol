import {
  REST,
  REST_YAW,
  type DiceEffect,
  type Key,
  type NodeTrack,
} from "../effect.ts";
import type { Vec3 } from "../math.ts";

export const DIE = ["die0", "die1"] as const;

export const diceBase: DiceEffect["base"] = {
  die0: { position: REST[0] },
  die1: { position: REST[1] },
  shadow0: { opacity: 0 },
  shadow1: { opacity: 0 },
};

export function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

/** A position track that stays put. */
export function still(
  node: NodeTrack["node"],
  at: Vec3,
  extra: Partial<NodeTrack> = {},
): NodeTrack {
  return { node, position: [{ t: 0, v: at }], energy: true, ...extra };
}

/** A periodic bob: starts and ends at `at`, so loop cycles join. */
export function bob(at: Vec3, height: number, sway = 0): Key<Vec3>[] {
  return [
    { t: 0, v: at },
    { t: 0.25, v: add(at, [sway, height * 0.7, 0]), ease: "out" },
    { t: 0.5, v: add(at, [0, height, 0]), ease: "inOut" },
    { t: 0.75, v: add(at, [-sway, height * 0.7, 0]), ease: "inOut" },
    { t: 1, v: at, ease: "in" },
  ];
}

/**
 * Both dice fall from `from` to their rest spots, tumbling two turns and bouncing once.
 * Rotation starts at no rotation (where every loop cycle ends) and ends turned about the
 * vertical only, so the steering rotation alone decides the top face.
 */
export function tumbleToRest(
  from: [Vec3, Vec3],
  startAt = 0,
  apex?: [Vec3, Vec3],
): NodeTrack[] {
  const span = 1 - startAt;
  const at = (x: number) => startAt + x * span;
  return DIE.map((node, i) => {
    const rest = REST[i]!;
    const position: Key<Vec3>[] = [{ t: 0, v: from[i]! }];
    if (startAt > 0) position.push({ t: startAt, v: from[i]! });
    if (apex) position.push({ t: at(0.4), v: apex[i]!, ease: "out" });
    position.push(
      { t: at(0.62), v: rest, ease: "in" },
      { t: at(0.76), v: add(rest, [0, 0.42, 0]), ease: "out" },
      { t: at(0.88), v: rest, ease: "in" },
      { t: at(0.94), v: add(rest, [0, 0.07, 0]), ease: "out" },
      { t: 1, v: rest, ease: "in" },
    );
    const rotation: Key<Vec3>[] = [{ t: 0, v: [0, 0, 0] }];
    if (startAt > 0) rotation.push({ t: startAt, v: [0, 0, 0] });
    rotation.push(
      { t: at(0.88), v: [720, REST_YAW[i]!, 360], ease: "out" },
      { t: 1, v: [720, REST_YAW[i]!, 360] },
    );
    return { node, position, rotation, energy: true };
  });
}

/** The request failed: the dice drift back towards the player and fade. */
export function fizzleFrom(
  from: [Vec3, Vec3],
  cue = "fizzle",
): DiceEffect["fizzle"] {
  return {
    duration: 600,
    cues: [{ t: 0, name: cue }],
    tracks: DIE.map((node, i) => ({
      node,
      position: [
        { t: 0, v: from[i]! },
        // Straight back towards the player, keeping their spacing so they never touch.
        { t: 1, v: [from[i]![0], 2.6, 5.4], ease: "in" },
      ],
      opacity: [
        { t: 0, v: 1 },
        { t: 1, v: 0, ease: "in" },
      ],
      energy: true,
    })),
    spins: DIE.map((node) => ({ node, axis: [1, 0.2, 0], turns: 1 })),
  };
}
