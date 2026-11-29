import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { EffectId } from "../src/dice/effect.ts";
import { EFFECT_IDS, EFFECTS, pickRandom } from "../src/dice/effects/index.ts";
import {
  FACES,
  orientationFor,
  topFace,
  type Face,
} from "../src/dice/faces.ts";
import { angleBetween, rotate } from "../src/dice/math.ts";
import {
  ballistic,
  BOARD_RADIUS,
  exitTime,
  MIN_DWELL,
  sample,
  schedule,
  type Grab,
  type Throw,
} from "../src/dice/sampler.ts";

const LATENCIES = [0, 60, 1500, 4000, 8000];

function landed(
  id: EffectId,
  faces: [Face, Face],
  latency: number,
  seed = 7,
): Throw {
  return { seed, energy: 1, resultAt: latency, faces, failedAt: null };
}

describe("orientations", () => {
  it("each of the 24 orientations puts the asked face on top", () => {
    for (const face of FACES)
      for (let k = 0; k < 4; k++)
        assert.equal(topFace(orientationFor(face, k)), face);
  });
});

describe("landing on the server's faces", () => {
  for (const id of EFFECT_IDS) {
    it(`${id}: all 36 face pairs at every latency`, () => {
      const effect = EFFECTS[id];
      for (const a of FACES)
        for (const b of FACES)
          for (const latency of LATENCIES) {
            const th = landed(id, [a, b], latency);
            const end = schedule(effect, th, 0).landingEndsAt!;
            const f = sample(effect, th, end + 50);
            assert.equal(f.schedule.phase, "rest");
            assert.deepEqual(
              [topFace(f.dice[0]), topFace(f.dice[1])],
              [a, b],
              `${id} ${a}${b} at ${latency} ms`,
            );
            // Resting flat: the top face points straight up.
            for (const [i, face] of [a, b].entries()) {
              const up = rotate(
                f.dice[i]!,
                {
                  1: [0, 1, 0],
                  6: [0, -1, 0],
                  2: [0, 0, 1],
                  5: [0, 0, -1],
                  3: [1, 0, 0],
                  4: [-1, 0, 0],
                }[face] as [number, number, number],
              );
              assert.ok(up[1] > 0.999, `${id} die ${i} is not flat`);
            }
          }
    });
  }
});

describe("timing", () => {
  for (const id of EFFECT_IDS) {
    it(`${id}: the loop ends on a cycle boundary after the reply and the minimum dwell`, () => {
      const effect = EFFECTS[id];
      const w = effect.windup.duration;
      const p = effect.loops[0].duration;
      for (const latency of [0, 30, 60, 333, 1499, 1500, 4000, 9000]) {
        const exit = exitTime(effect, latency);
        assert.ok(exit >= latency && exit >= MIN_DWELL && exit >= w);
        assert.ok(
          Math.abs(((exit - w) / p) % 1) < 1e-9 ||
            Math.abs((((exit - w) / p) % 1) - 1) < 1e-9,
        );
        assert.ok(exit - Math.max(latency, MIN_DWELL, w) < p + 1e-9);
      }
    });
  }
});

describe("seamless joins", () => {
  // A visible die must not jump at windup → loop, between loop cycles, or loop → landing.
  for (const id of EFFECT_IDS) {
    it(`${id}: no visible jump at phase boundaries`, () => {
      const effect = EFFECTS[id];
      const th = landed(id, [3, 5], 5000);
      const w = effect.windup.duration;
      const p = effect.loops[0].duration;
      const exit = schedule(effect, th, 0).exitAt!;
      const joins = [
        w,
        w + p,
        w + 2 * p,
        w + Math.ceil((1500 - w) / p) * p,
        w + Math.ceil((4000 - w) / p) * p,
        exit,
      ];
      for (const at of joins) {
        const a = sample(effect, th, at - 0.01);
        const b = sample(effect, th, at + 0.01);
        for (const node of ["die0", "die1"] as const) {
          const pa = a.nodes[node];
          const pb = b.nodes[node];
          if (pa.opacity < 0.05 || pb.opacity < 0.05) continue;
          const move = Math.hypot(
            pa.position[0] - pb.position[0],
            pa.position[1] - pb.position[1],
            pa.position[2] - pb.position[2],
          );
          assert.ok(
            move < 0.05,
            `${id} ${node} jumps ${move.toFixed(2)} at ${at} ms`,
          );
          assert.ok(
            angleBetween(pa.rotation, pb.rotation) < 3,
            `${id} ${node} turns abruptly at ${at} ms`,
          );
        }
      }
    });
  }

  it("the drawn die never jumps while it can be seen", () => {
    // Steering changes S only while the die is hidden, off-screen or spinning fast (spin-swap blends).
    const onScreen = (p: number[]) =>
      Math.abs(p[0]!) < 4.5 && p[1]! < 7 && p[2]! < 5.2 && p[2]! > -4;
    for (const id of EFFECT_IDS) {
      const effect = EFFECTS[id];
      const th = landed(id, [3, 5], 60);
      const exit = schedule(effect, th, 0).exitAt!;
      const a = sample(effect, th, exit - 0.01);
      const b = sample(effect, th, exit + 0.01);
      for (const [i, node] of (["die0", "die1"] as const).entries()) {
        const seen =
          a.nodes[node].opacity > 0.05 &&
          b.nodes[node].opacity > 0.05 &&
          onScreen(b.nodes[node].position);
        if (seen)
          assert.ok(
            angleBetween(a.dice[i]!, b.dice[i]!) < 3,
            `${id} ${node} visibly snaps`,
          );
      }
    }
  });

  it("loop spins are whole turns, so cycles join", () => {
    for (const id of EFFECT_IDS)
      for (const loop of EFFECTS[id].loops)
        for (const spin of loop.spins ?? [])
          if (spin.node === "die0" || spin.node === "die1")
            assert.equal(spin.turns % 1, 0, `${id} ${spin.node}`);
  });
});

describe("starting from the resting dice", () => {
  it("frame 0 shows the faces that were showing, turned as they rested", () => {
    for (const id of EFFECT_IDS) {
      const th: Throw = {
        seed: 3,
        energy: 1,
        resultAt: 60,
        faces: [2, 5],
        failedAt: null,
        from: [6, 1],
      };
      const f = sample(EFFECTS[id], th, 0);
      assert.deepEqual([topFace(f.dice[0]), topFace(f.dice[1])], [6, 1], id);
    }
  });
});

describe("determinism", () => {
  it("the same seed and time give the same frame", () => {
    for (const id of EFFECT_IDS) {
      const th = landed(id, [6, 2], 60, 42);
      for (const t of [0, 100, 333, 700, 1200])
        assert.deepEqual(
          sample(EFFECTS[id], th, t),
          sample(EFFECTS[id], th, t),
        );
    }
  });

  it("energy changes height, never the result", () => {
    const th = { ...landed("quickDrop", [4, 4], 60), energy: 1.3 };
    const end = schedule(EFFECTS.quickDrop, th, 0).landingEndsAt!;
    const f = sample(EFFECTS.quickDrop, th, end + 10);
    assert.deepEqual([topFace(f.dice[0]), topFace(f.dice[1])], [4, 4]);
  });

  it("a failed request ends without landing", () => {
    const th: Throw = {
      seed: 1,
      energy: 1,
      resultAt: null,
      faces: null,
      failedAt: 900,
    };
    const s = schedule(EFFECTS.cupSlam, th, 5000);
    assert.equal(s.phase, "gone");
  });
});

describe("Random", () => {
  it("never repeats and skips heavy effects on a low tier", () => {
    const history: EffectId[] = [];
    for (let seed = 1; seed < 400; seed++) {
      const id = pickRandom(history, seed, true);
      assert.notEqual(id, history[history.length - 1]);
      assert.notEqual(EFFECTS[id].cost, "heavy");
      history.push(id);
    }
  });
});

describe("Grab & Drop", () => {
  const effect = EFFECTS.grabDrop;
  const GRABS: Grab[] = [
    // Held still in the middle.
    {
      at: [
        [-0.55, 2.2, 0.4],
        [0.55, 2.3, 0.3],
      ],
      vel: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    // Flicked hard to the right from the left edge.
    {
      at: [
        [-2.2, 2.2, 0],
        [-1.1, 2.3, 0],
      ],
      vel: [
        [9, 0, -3],
        [9, 0, -3],
      ],
    },
    // Thrown up and away from the camera.
    {
      at: [
        [0, 2.6, 1.5],
        [1, 2.7, 1.4],
      ],
      vel: [
        [-1, 2, -4],
        [-1, 2, -4],
      ],
    },
  ];
  const grabbed = (g: Grab, faces: [Face, Face], latency: number): Throw => ({
    ...landed("grabDrop", faces, latency),
    grab: g,
  });

  it("starts exactly where the dice were let go", () => {
    for (const g of GRABS) {
      const f = sample(effect, grabbed(g, [1, 2], 60), 0);
      for (const [i, node] of (["die0", "die1"] as const).entries())
        for (let k = 0; k < 3; k++)
          assert.ok(Math.abs(f.nodes[node].position[k]! - g.at[i]![k]!) < 1e-6);
    }
  });

  it("falls under gravity: never below the floor, never off the board", () => {
    for (const g of GRABS)
      for (const i of [0, 1] as const)
        for (let t = 0; t <= 2; t += 0.01) {
          const p = ballistic(g.at[i], g.vel[i], t);
          assert.ok(p[1] >= 0.5 - 1e-9, `below the floor at ${t}s`);
          assert.ok(Math.hypot(p[0], p[2]) <= BOARD_RADIUS + 1e-9);
        }
  });

  it("lands on all 36 face pairs from any grab", () => {
    for (const g of GRABS)
      for (const a of FACES)
        for (const b of FACES)
          for (const latency of [0, 1500, 8000]) {
            const th = grabbed(g, [a, b], latency);
            const end = schedule(effect, th, 0).landingEndsAt!;
            const f = sample(effect, th, end + 50);
            assert.deepEqual([topFace(f.dice[0]), topFace(f.dice[1])], [a, b]);
          }
  });

  it("no visible jump at phase boundaries from any grab", () => {
    for (const g of GRABS) {
      const th = grabbed(g, [6, 2], 5000);
      const w = effect.windup.duration;
      const p = effect.loops[0].duration;
      for (const at of [w, w + p, w + 2 * p, schedule(effect, th, 0).exitAt!]) {
        const x = sample(effect, th, at - 0.01);
        const y = sample(effect, th, at + 0.01);
        for (const node of ["die0", "die1"] as const) {
          const pa = x.nodes[node].position;
          const pb = y.nodes[node].position;
          const move = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]);
          assert.ok(
            move < 0.05,
            `${node} jumps ${move.toFixed(2)} at ${at} ms`,
          );
          assert.ok(
            angleBetween(x.nodes[node].rotation, y.nodes[node].rotation) < 3,
          );
        }
      }
    }
  });
});
