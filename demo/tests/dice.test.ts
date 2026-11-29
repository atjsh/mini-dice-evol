import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { overlap, reach, restHeight } from "../src/dice/cube.ts";
import { TRAY_RADIUS, type EffectId } from "../src/dice/effect.ts";
import { EFFECT_IDS, EFFECTS, pickRandom } from "../src/dice/effects/index.ts";
import {
  FACES,
  orientationFor,
  topFace,
  type Face,
} from "../src/dice/faces.ts";
import { angleBetween, rotate, type Vec3 } from "../src/dice/math.ts";
import {
  ballistic,
  BOARD_RADIUS,
  exitTime,
  MIN_DWELL,
  sample,
  schedule,
  type Frame,
  type Grab,
  type NodePose,
  type Throw,
} from "../src/dice/sampler.ts";
import { blobShadow } from "../src/dice/stage/shadow.ts";
import { cupInner, onScreen } from "./scene.ts";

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
          if (!onScreen(pa.position) && !onScreen(pb.position)) continue;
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
          (onScreen(a.nodes[node].position) ||
            onScreen(b.nodes[node].position));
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

interface FrameCase {
  id: EffectId;
  th: Throw;
  t: number;
  f: Frame;
  prev: Frame | null;
  label: string;
}

/** Every effect, every way a throw can go, sampled each `step` ms to the end. */
function* everyFrame(step = 2): Generator<FrameCase> {
  const cases = [
    { resultAt: 60, failedAt: null },
    { resultAt: 1600, failedAt: null },
    { resultAt: 4200, failedAt: null },
    { resultAt: null, failedAt: 900 },
  ];
  for (const id of EFFECT_IDS)
    for (const c of cases)
      for (const seed of [3, 11]) {
        const th: Throw = {
          seed,
          energy: seed === 3 ? 1.3 : 0.7,
          resultAt: c.resultAt,
          faces: c.resultAt === null ? null : [6, 1],
          failedAt: c.failedAt,
          from: [5, 3],
        };
        const effect = EFFECTS[id];
        const end = schedule(effect, th, 0).landingEndsAt! + 40;
        let prev: Frame | null = null;
        for (let t = 0; t <= end; t += step) {
          const f = sample(effect, th, t);
          yield {
            id,
            th,
            t,
            f,
            prev,
            label: `${id} seed ${seed} reply ${c.resultAt ?? "fail"} at ${t} ms`,
          };
          prev = f;
        }
      }
}

const DIE_NODES = ["die0", "die1"] as const;

describe("physical", () => {
  it("no die sinks into the felt", () => {
    for (const { f, label } of everyFrame())
      for (const [i, node] of DIE_NODES.entries()) {
        const n = f.nodes[node];
        if (n.opacity < 0.05) continue;
        if (Math.hypot(n.position[0], n.position[2]) > TRAY_RADIUS) continue;
        const low = n.position[1] - restHeight(f.dice[i]!, n.scale);
        assert.ok(
          low > -1e-6,
          `${label}: ${node} ${(-low).toFixed(3)} into the felt`,
        );
      }
  });

  it("the dice never pass through each other", () => {
    for (const { f, label } of everyFrame()) {
      const [a, b] = [f.nodes.die0, f.nodes.die1];
      if (a.opacity < 0.05 || b.opacity < 0.05) continue;
      const o = overlap(
        a.position,
        f.dice[0],
        b.position,
        f.dice[1],
        a.scale,
        b.scale,
      );
      assert.ok(o < 0.01, `${label}: dice overlap ${o.toFixed(3)}`);
    }
  });

  it("dice under a lowered cup stay inside it", () => {
    for (const { id, f, label } of everyFrame()) {
      if (!EFFECTS[id].props.includes("cup")) continue;
      const cup = f.nodes.cup.position;
      for (const [i, node] of DIE_NODES.entries()) {
        const n = f.nodes[node];
        if (n.opacity < 0.05) continue;
        const top = n.position[1] + restHeight(f.dice[i]!, n.scale) - cup[1];
        if (top < 0 || cup[1] > 1.2) continue; // below the mouth, or the cup is up
        let worst = -Infinity;
        for (let k = 0; k < 24; k++) {
          const a = (k / 24) * Math.PI * 2;
          const d: Vec3 = [Math.cos(a), 0, Math.sin(a)];
          const out =
            (n.position[0] - cup[0]) * d[0] +
            (n.position[2] - cup[2]) * d[2] +
            reach(f.dice[i]!, d, n.scale);
          worst = Math.max(worst, out);
        }
        // Checked at the die's top, where the tapered cup is narrowest.
        assert.ok(
          worst <= cupInner(top),
          `${label}: ${node} pokes ${(worst - cupInner(top)).toFixed(2)} through the cup`,
        );
      }
    }
  });

  it("props never jump", () => {
    for (const { id, f, prev, label } of everyFrame(1)) {
      if (!prev) continue;
      for (const p of EFFECTS[id].props) {
        const a: NodePose = prev.nodes[p];
        const b: NodePose = f.nodes[p];
        const move = Math.hypot(
          a.position[0] - b.position[0],
          a.position[1] - b.position[1],
          a.position[2] - b.position[2],
        );
        assert.ok(move < 0.2, `${label}: ${p} jumps ${move.toFixed(2)}`);
        assert.ok(
          Math.abs(a.scale - b.scale) < 0.1,
          `${label}: ${p} scale pops`,
        );
        assert.ok(
          Math.abs(a.opacity - b.opacity) < 0.2,
          `${label}: ${p} opacity pops`,
        );
      }
    }
  });

  it("shadows never pop", () => {
    for (const { id, f, prev, label } of everyFrame(1)) {
      if (!prev) continue;
      const cup = f.nodes.cup;
      const covered = (x: number, z: number) =>
        EFFECTS[id].props.includes("cup") &&
        cup.position[1] < 0.5 &&
        Math.hypot(x - cup.position[0], z - cup.position[2]) < 1.7;
      for (const node of DIE_NODES) {
        const a = blobShadow(
          prev.nodes[node].position,
          prev.nodes[node].opacity,
          prev.nodes[node].scale,
        );
        const b = blobShadow(
          f.nodes[node].position,
          f.nodes[node].opacity,
          f.nodes[node].scale,
        );
        if (covered(a.x, a.z) && covered(b.x, b.z)) continue;
        assert.ok(
          Math.abs(a.alpha - b.alpha) < 0.1,
          `${label}: ${node} shadow pops ${a.alpha.toFixed(2)}→${b.alpha.toFixed(2)}`,
        );
        if (Math.max(a.alpha, b.alpha) > 0.05) {
          assert.ok(
            Math.abs(a.size - b.size) < 0.1,
            `${label}: ${node} shadow size pops`,
          );
          assert.ok(
            Math.hypot(a.x - b.x, a.z - b.z) < 0.2,
            `${label}: ${node} shadow jumps`,
          );
        }
      }
    }
  });

  it(
    "in flight, velocity changes only by gravity and spin stays constant",
    { todo: "Stage 3: flights and contacts" },
    () => {},
  );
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
