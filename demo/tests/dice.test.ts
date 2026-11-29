import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { overlap, reach, restHeight } from "../src/dice/cube.ts";
import {
  TRAY_RADIUS,
  type EffectId,
  type PlayBounds,
} from "../src/dice/effect.ts";
import { EFFECT_IDS, EFFECTS, pickRandom } from "../src/dice/effects/index.ts";
import {
  FACES,
  orientationFor,
  topFace,
  type Face,
} from "../src/dice/faces.ts";
import { mul, rotate, type Quat, type Vec3 } from "../src/dice/math.ts";
import { G, len } from "../src/dice/physics/body.ts";
import {
  segAt,
  SWAP_BLUR_MS,
  SWAP_SPIN,
  type Seg,
} from "../src/dice/physics/plan.ts";
import { planFor } from "../src/dice/physics/throws.ts";
import {
  sample,
  schedule,
  type Frame,
  type Grab,
  type NodePose,
  type Throw,
} from "../src/dice/sampler.ts";
import { blobShadow } from "../src/dice/stage/shadow.ts";
import { cupInner, onScreen } from "./scene.ts";

const DIE = ["die0", "die1"] as const;

function throwOf(
  id: EffectId,
  seed: number,
  reply: number | null,
  faces: [Face, Face] = [6, 1],
  extra: Partial<Throw> = {},
): Throw {
  void id;
  return {
    seed,
    energy: 0.7 + ((seed * 37) % 61) / 100,
    resultAt: reply,
    faces: reply === null ? null : faces,
    failedAt: null,
    from: [5, 3],
    ...extra,
  };
}

/** When the throw is over: resting, or gone. */
function endOf(id: EffectId, th: Throw): number {
  const s = schedule(EFFECTS[id], th, Infinity);
  return (s.landingEndsAt ?? 3000) + 20;
}

const top = (f: Frame) => [topFace(f.dice[0]), topFace(f.dice[1])];

const NORMAL: Record<Face, Vec3> = {
  1: [0, 1, 0],
  6: [0, -1, 0],
  2: [0, 0, 1],
  5: [0, 0, -1],
  3: [1, 0, 0],
  4: [-1, 0, 0],
};

describe("orientations", () => {
  it("each of the 24 orientations puts the asked face on top", () => {
    for (const face of FACES)
      for (let k = 0; k < 4; k++)
        assert.equal(topFace(orientationFor(face, k)), face);
  });
});

describe("landing on the server's faces", () => {
  for (const id of EFFECT_IDS) {
    it(`${id}: all 36 face pairs at every reply time, flat and inside the tray`, () => {
      for (const a of FACES)
        for (const b of FACES)
          for (const reply of [0, 60, 500, 1500, 4000, 8000]) {
            const th = throwOf(id, a * 7 + b, reply, [a, b]);
            const f = sample(EFFECTS[id], th, endOf(id, th));
            const label = `${id} ${a}${b} at ${reply} ms`;
            assert.equal(f.schedule.phase, "rest", label);
            assert.deepEqual(top(f), [a, b], label);
            for (const [i, node] of DIE.entries()) {
              const n = f.nodes[node];
              // Lying flat on the felt: the top face points straight up.
              const up = rotate(f.dice[i]!, NORMAL[[a, b][i] as Face]);
              assert.ok(up[1] > 0.999, `${label}: die ${i} is not flat`);
              assert.ok(
                Math.abs(n.position[1] - 0.5) < 1e-6,
                `${label}: die ${i} floats`,
              );
              assert.ok(
                Math.hypot(n.position[0], n.position[2]) + 0.72 <= TRAY_RADIUS,
                `${label}: die ${i} rests in the rim`,
              );
            }
          }
    });
  }

  it("a failed request ends without landing", () => {
    for (const id of EFFECT_IDS) {
      const th = throwOf(id, 3, null, [1, 1], { failedAt: 900 });
      assert.equal(schedule(EFFECTS[id], th, 20000).phase, "gone", id);
    }
  });
});

interface Case {
  id: EffectId;
  th: Throw;
  label: string;
}

/** Every effect over a sweep of reply times (and a failure), a few seeds each. */
function* sweep(step = 250, seeds = [3, 11]): Generator<Case> {
  for (const id of EFFECT_IDS)
    for (const seed of seeds) {
      for (let reply = 0; reply <= 3000; reply += step)
        yield {
          id,
          th: throwOf(id, seed, reply),
          label: `${id} seed ${seed} reply ${reply}`,
        };
      yield {
        id,
        th: throwOf(id, seed, null, [1, 1], { failedAt: 900 }),
        label: `${id} seed ${seed} failed`,
      };
    }
}

const dist = (a: Vec3, b: Vec3) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

describe("physical", () => {
  it("no die sinks into the felt, and the dice never pass through each other", () => {
    for (const { id, th, label } of sweep()) {
      const end = endOf(id, th);
      for (let t = 0; t <= end; t += 3) {
        const f = sample(EFFECTS[id], th, t);
        const [a, b] = [f.nodes.die0, f.nodes.die1];
        for (const [i, n] of [a, b].entries()) {
          if (n.opacity < 0.05) continue;
          if (Math.hypot(n.position[0], n.position[2]) > TRAY_RADIUS) continue;
          const low = n.position[1] - restHeight(f.dice[i]!);
          assert.ok(
            low > -1e-3,
            `${label} at ${t}: die ${i} ${(-low).toFixed(3)} into the felt`,
          );
        }
        if (a.opacity > 0.05 && b.opacity > 0.05) {
          const o = overlap(a.position, f.dice[0], b.position, f.dice[1]);
          assert.ok(o < 0.01, `${label} at ${t}: dice overlap ${o.toFixed(3)}`);
        }
      }
    }
  });

  it("in flight, only gravity changes the velocity, and the spin stays constant", () => {
    for (const { id, th, label } of sweep(500, [5])) {
      const plan = planFor(EFFECTS[id], th);
      for (const [i, d] of plan.dice.entries())
        for (const seg of d.segs) {
          if (seg.kind !== "fly" || seg.t1 - seg.t0 < 8) continue;
          const at = (t: number) => sample(EFFECTS[id], th, t).nodes[DIE[i]!];
          const t = seg.t0 + 2;
          const n = [at(t), at(t + 2), at(t + 4)];
          // Second difference over 2 ms steps: (0, −G·dt², 0).
          const dd = [0, 1, 2].map(
            (k) =>
              n[2]!.position[k]! - 2 * n[1]!.position[k]! + n[0]!.position[k]!,
          );
          assert.ok(
            Math.abs(dd[0]!) < 1e-6 && Math.abs(dd[2]!) < 1e-6,
            `${label}: sideways force in flight`,
          );
          assert.ok(
            Math.abs(dd[1]! + G * 0.002 ** 2) < 1e-6,
            `${label}: not gravity in flight`,
          );
          // Constant spin: the same turn over each step.
          const step = (x: Quat, y: Quat) =>
            mul(y, [-x[0], -x[1], -x[2], x[3]]);
          const s1 = step(n[0]!.rotation, n[1]!.rotation);
          const s2 = step(n[1]!.rotation, n[2]!.rotation);
          const dot = Math.abs(
            s1[0] * s2[0] + s1[1] * s2[1] + s1[2] * s2[2] + s1[3] * s2[3],
          );
          assert.ok(dot > 1 - 1e-9, `${label}: spin changes in flight`);
        }
    }
  });

  it("steering switches only out of sight or inside a fast spin, before any settling", () => {
    for (const { id, th, label } of sweep(100, [3, 11, 29])) {
      const plan = planFor(EFFECTS[id], th);
      for (const d of plan.dice) {
        if (d.restAt === null) continue;
        assert.ok(d.swapAt !== null, `${label}: rests without steering`);
        const at = segAt(d.segs, d.swapAt!);
        const before = segAt(d.segs, d.swapAt! - 1e-6);
        const hidden = (s: Seg) => s.kind === "hidden";
        const fast = (s: Seg) =>
          s.kind === "fly" &&
          len(s.s.w) >= SWAP_SPIN - 1e-9 &&
          s.t1 - s.t0 >= SWAP_BLUR_MS;
        assert.ok(
          hidden(at) || hidden(before) || fast(at),
          `${label}: steering switches in plain view (${at.kind})`,
        );
        for (const s of d.segs)
          if (s.kind === "tip" || s.kind === "rest")
            assert.ok(s.t0 >= d.swapAt!, `${label}: settles before steering`);
      }
    }
  });

  it("a later reply never changes what happened before it", () => {
    for (const id of EFFECT_IDS)
      for (const seed of [2, 7]) {
        const none = throwOf(id, seed, null);
        for (const reply of [60, 700, 1900, 3200]) {
          const th = throwOf(id, seed, reply);
          for (let t = 0; t < reply; t += 9) {
            const a = sample(EFFECTS[id], th, t);
            const b = sample(EFFECTS[id], none, t);
            for (const node of [...DIE, "cup", "spoon", "rune"] as const)
              assert.deepEqual(
                a.nodes[node].position,
                b.nodes[node].position,
                `${id} seed ${seed}: ${node} differs at ${t} ms before a reply at ${reply}`,
              );
          }
        }
      }
  });

  it("dice under a lowered cup stay inside it", () => {
    for (const { id, th, label } of sweep(250, [3, 11, 17])) {
      if (id !== "cupSlam") continue;
      const end = endOf(id, th);
      for (let t = 0; t <= end; t += 2) {
        const f = sample(EFFECTS.cupSlam, th, t);
        const cup = f.nodes.cup.position;
        for (const [i, node] of DIE.entries()) {
          const n = f.nodes[node];
          if (n.opacity < 0.05) continue;
          const topY = n.position[1] + restHeight(f.dice[i]!) - cup[1];
          if (topY < 0 || cup[1] > 1.2) continue;
          let worst = -Infinity;
          for (let k = 0; k < 24; k++) {
            const a = (k / 24) * Math.PI * 2;
            const d: Vec3 = [Math.cos(a), 0, Math.sin(a)];
            worst = Math.max(
              worst,
              (n.position[0] - cup[0]) * d[0] +
                (n.position[2] - cup[2]) * d[2] +
                reach(f.dice[i]!, d),
            );
          }
          assert.ok(
            worst <= cupInner(topY),
            `${label} at ${t}: ${node} pokes through the cup`,
          );
        }
      }
    }
  });

  it("props, dice and shadows never jump or pop", () => {
    for (const { id, th, label } of sweep(500, [3])) {
      const end = endOf(id, th);
      let prev: Frame | null = null;
      for (let t = 0; t <= end; t += 1) {
        const f = sample(EFFECTS[id], th, t);
        if (prev) {
          for (const p of EFFECTS[id].props) {
            const a: NodePose = prev.nodes[p];
            const b: NodePose = f.nodes[p];
            const move = dist(a.position, b.position);
            assert.ok(
              move < 0.2,
              `${label} at ${t}: ${p} jumps ${move.toFixed(2)}`,
            );
            assert.ok(
              Math.abs(a.scale - b.scale) < 0.1,
              `${label} at ${t}: ${p} scale pops`,
            );
            assert.ok(
              Math.abs(a.opacity - b.opacity) < 0.2,
              `${label} at ${t}: ${p} opacity pops`,
            );
          }
          for (const node of DIE) {
            const a: NodePose = prev.nodes[node];
            const b: NodePose = f.nodes[node];
            // A die in sight never teleports. The fastest real motion is the spoon's fling.
            const limit = id === "spoonCatapult" ? 0.12 : 0.07;
            if (
              a.opacity > 0.05 &&
              b.opacity > 0.05 &&
              (onScreen(a.position) || onScreen(b.position))
            ) {
              const move = dist(a.position, b.position);
              assert.ok(
                move < limit,
                `${label} at ${t}: ${node} jumps ${move.toFixed(2)}`,
              );
            }
            const sa = blobShadow(a.position, a.opacity, a.scale);
            const sb = blobShadow(b.position, b.opacity, b.scale);
            const cup = f.nodes.cup.position;
            const covered =
              EFFECTS[id].props.includes("cup") &&
              cup[1] < 0.5 &&
              Math.hypot(sb.x - cup[0], sb.z - cup[2]) < 1.7;
            if (!covered)
              assert.ok(
                Math.abs(sa.alpha - sb.alpha) < 0.1,
                `${label} at ${t}: ${node} shadow pops`,
              );
          }
        }
        prev = f;
      }
    }
  });

  it("with a late reply, thrown dice keep moving and never settle before it", () => {
    for (const id of ["quickDrop", "grabDrop"] as const)
      for (const seed of [1, 4, 9]) {
        const th = throwOf(id, seed, 4200);
        const plan = planFor(EFFECTS[id], th);
        for (const d of plan.dice) {
          // Off the table (out of sight) before the reply, back in after it.
          assert.ok(
            d.segs.some((s) => s.kind === "hidden" && s.t0 < 4200),
            `${id} seed ${seed}: never leaves the table`,
          );
          for (const s of d.segs)
            if (s.kind === "tip" || s.kind === "rest")
              assert.ok(
                s.t0 > 4200,
                `${id} seed ${seed}: settles before the reply`,
              );
        }
      }
  });
});

describe("chained throws", () => {
  it("each throw starts where the last ended, and still never sinks, overlaps or misses a face", () => {
    let rest: Throw["rest"];
    for (let n = 0; n < 120; n++) {
      const id = EFFECT_IDS[(n * 7) % EFFECT_IDS.length]!;
      const faces: [Face, Face] = [
        (1 + (n % 6)) as Face,
        (1 + ((n * 5) % 6)) as Face,
      ];
      const reply = [60, 60, 60, 900, 2600][n % 5]!;
      const th = throwOf(id, 1000 + n, reply, faces, { rest });
      const end = endOf(id, th);
      for (let t = 0; t <= end; t += 4) {
        const f = sample(EFFECTS[id], th, t);
        const [a, b] = [f.nodes.die0, f.nodes.die1];
        if (a.opacity > 0.05 && b.opacity > 0.05)
          assert.ok(
            overlap(a.position, f.dice[0], b.position, f.dice[1]) < 0.01,
            `throw ${n} (${id}): dice overlap at ${t} ms`,
          );
        for (const [i, d] of [a, b].entries())
          if (
            d.opacity > 0.05 &&
            Math.hypot(d.position[0], d.position[2]) < TRAY_RADIUS
          )
            assert.ok(
              d.position[1] - restHeight(f.dice[i]!) > -1e-3,
              `throw ${n} (${id}): die ${i} sinks at ${t} ms`,
            );
      }
      const f = sample(EFFECTS[id], th, end);
      assert.deepEqual(top(f), faces, `throw ${n} (${id})`);
      rest = [
        { p: f.nodes.die0.position, q: f.dice[0] },
        { p: f.nodes.die1.position, q: f.dice[1] },
      ];
    }
  });
});

describe("variety and determinism", () => {
  it("the same seed and time give the same frame", () => {
    for (const id of EFFECT_IDS)
      for (const t of [0, 100, 333, 700, 1200])
        assert.deepEqual(
          sample(EFFECTS[id], throwOf(id, 42, 60), t),
          sample(EFFECTS[id], throwOf(id, 42, 60), t),
        );
  });

  it("dice come to rest in different places", () => {
    for (const id of EFFECT_IDS) {
      const spots = new Set<string>();
      for (let seed = 1; seed <= 12; seed++) {
        const th = throwOf(id, seed, 60);
        const p = sample(EFFECTS[id], th, endOf(id, th)).nodes.die0.position;
        spots.add(`${p[0].toFixed(1)},${p[2].toFixed(1)}`);
      }
      assert.ok(
        spots.size >= 8,
        `${id}: only ${spots.size} resting spots in 12 throws`,
      );
    }
  });

  it("a throw starts from where the dice lay", () => {
    const rest: [{ p: Vec3; q: Quat }, { p: Vec3; q: Quat }] = [
      { p: [-1.6, 0.5, 1.2], q: orientationFor(2, 1) },
      { p: [0.4, 0.5, -1.7], q: orientationFor(4, 3) },
    ];
    for (const id of EFFECT_IDS) {
      if (EFFECTS[id].held) continue;
      const f = sample(EFFECTS[id], throwOf(id, 5, 60, [1, 1], { rest }), 0);
      for (const [i, node] of DIE.entries()) {
        assert.ok(
          dist(f.nodes[node].position, rest[i]!.p) < 1e-6,
          `${id}: die ${i} starts elsewhere`,
        );
        assert.equal(
          topFace(f.dice[i]!),
          [2, 4][i],
          `${id}: die ${i} starts on another face`,
        );
      }
    }
  });

  it("planning a throw is quick", () => {
    const t0 = performance.now();
    let n = 0;
    for (const id of EFFECT_IDS)
      for (let seed = 1; seed <= 20; seed++, n++)
        planFor(EFFECTS[id], throwOf(id, seed, 60));
    const each = (performance.now() - t0) / n;
    assert.ok(each < 15, `${each.toFixed(1)} ms per plan`);
  });
});

describe("Grab & Drop", () => {
  const effect = EFFECTS.grabDrop;
  const GRABS: Grab[] = [
    {
      at: [
        [-0.78, 2.2, 0.4],
        [0.78, 2.3, 0.3],
      ],
      vel: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    {
      at: [
        [-2.0, 2.2, 0],
        [-0.4, 2.3, 0],
      ],
      vel: [
        [9, 0, -3],
        [9, 0, -3],
      ],
    },
    {
      at: [
        [0, 2.6, 1.5],
        [1.6, 2.7, 1.4],
      ],
      vel: [
        [-1, 2, -4],
        [-1, 2, -4],
      ],
    },
  ];

  it("is let go exactly where it was held, when it was released", () => {
    for (const g of GRABS) {
      const th = throwOf("grabDrop", 3, 60, [1, 2], {
        grab: g,
        releasedAt: 400,
      });
      for (const t of [0, 200, 400]) {
        const f = sample(effect, th, t);
        for (const [i, node] of DIE.entries())
          assert.ok(dist(f.nodes[node].position, g.at[i]!) < 1e-6);
      }
    }
  });

  it("while held, nothing is decided", () => {
    const th = throwOf("grabDrop", 3, 60, [1, 2], { releasedAt: null });
    assert.notEqual(schedule(effect, th, 5000).phase, "rest");
  });

  it("lands on all 36 face pairs from any grab and release time", () => {
    for (const g of GRABS)
      for (const a of FACES)
        for (const b of FACES)
          for (const [reply, released] of [
            [60, 0],
            [60, 800],
            [1500, 300],
          ] as const) {
            const th = throwOf("grabDrop", a + b, reply, [a, b], {
              grab: g,
              releasedAt: released,
            });
            const f = sample(effect, th, endOf("grabDrop", th));
            assert.deepEqual(top(f), [a, b]);
          }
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

describe("viewport rect bounds", () => {
  const RECTS: {
    name: string;
    bounds: Extract<PlayBounds, { kind: "rect" }>;
  }[] = [
    {
      name: "portrait mobile",
      bounds: { kind: "rect", minX: -2.4, maxX: 2.4, minZ: -4.2, maxZ: 3.4 },
    },
    {
      name: "landscape desktop",
      bounds: { kind: "rect", minX: -5.2, maxX: 5.2, minZ: -3.6, maxZ: 3.0 },
    },
  ];

  for (const { name, bounds } of RECTS) {
    it(`quickDrop (${name}): all 36 face pairs land flat inside rect walls`, () => {
      const spawn: [{ p: Vec3; q: Quat }, { p: Vec3; q: Quat }] = [
        { p: [-0.78, 0.5, bounds.maxZ - 0.7], q: orientationFor(5, 0) },
        { p: [0.78, 0.5, bounds.maxZ - 0.75], q: orientationFor(3, 0) },
      ];
      for (const a of FACES)
        for (const b of FACES) {
          const th = throwOf("quickDrop", a * 11 + b, 60, [a, b], {
            rest: spawn,
            bounds,
          });
          const f = sample(EFFECTS.quickDrop, th, endOf("quickDrop", th));
          const label = `rect ${name} quickDrop ${a}${b}`;
          assert.equal(f.schedule.phase, "rest", label);
          assert.deepEqual(top(f), [a, b], label);
          for (const node of DIE) {
            const p = f.nodes[node].position;
            assert.ok(Math.abs(p[1] - 0.5) < 1e-6, `${label}: floats`);
            assert.ok(
              p[0] >= bounds.minX + 0.5 && p[0] <= bounds.maxX - 0.5,
              `${label}: x=${p[0]} escaped rect`,
            );
            assert.ok(
              p[2] >= bounds.minZ + 0.5 && p[2] <= bounds.maxZ - 0.5,
              `${label}: z=${p[2]} escaped rect`,
            );
          }
        }
    });

    it(`grabDrop (${name}): high-velocity corner flings bounce off rect walls without sinking or overlapping`, () => {
      const grabs: Grab[] = [
        {
          at: [
            [bounds.minX + 1.0, 2.8, bounds.maxZ - 1.0],
            [bounds.minX + 2.5, 2.8, bounds.maxZ - 1.0],
          ],
          vel: [
            [13, 1, -11],
            [13, 1, -11],
          ],
        },
        {
          at: [
            [bounds.maxX - 2.5, 2.8, bounds.minZ + 1.0],
            [bounds.maxX - 1.0, 2.8, bounds.minZ + 1.0],
          ],
          vel: [
            [-12, 0.5, 10],
            [-12, 0.5, 10],
          ],
        },
      ];
      for (const g of grabs)
        for (const reply of [60, 1500, 4200]) {
          const th = throwOf("grabDrop", reply + 17, reply, [6, 2], {
            grab: g,
            releasedAt: 180,
            bounds,
          });
          const end = endOf("grabDrop", th);
          for (let t = 0; t <= end; t += 4) {
            const f = sample(EFFECTS.grabDrop, th, t);
            const [da, db] = [f.nodes.die0, f.nodes.die1];
            for (const [i, d] of [da, db].entries()) {
              if (d.opacity < 0.05) continue;
              if (
                d.position[0] >= bounds.minX &&
                d.position[0] <= bounds.maxX &&
                d.position[2] >= bounds.minZ &&
                d.position[2] <= bounds.maxZ
              ) {
                assert.ok(
                  d.position[1] - restHeight(f.dice[i]!) > -1e-3,
                  `rect ${name} reply ${reply} at ${t}: die ${i} sinks`,
                );
              }
            }
            if (da.opacity > 0.05 && db.opacity > 0.05) {
              assert.ok(
                overlap(da.position, f.dice[0], db.position, f.dice[1]) < 0.01,
                `rect ${name} reply ${reply} at ${t}: dice overlap`,
              );
            }
          }
          const final = sample(EFFECTS.grabDrop, th, end);
          assert.equal(final.schedule.phase, "rest");
          assert.deepEqual(top(final), [6, 2]);
        }
    });

    it(`late reply (${name}): exits and re-enters strictly past exitZ without premature cut-off`, () => {
      const rectWithExit: PlayBounds = {
        ...bounds,
        exitZ: bounds.maxZ + 3.8,
      };
      const th = throwOf("quickDrop", 73, 4000, [4, 5], {
        bounds: rectWithExit,
      });
      const plan = planFor(EFFECTS.quickDrop, th);
      for (const d of plan.dice) {
        const hiddenSeg = d.segs.find((s) => s.kind === "hidden");
        assert.ok(hiddenSeg, `${name}: expected die to leave off-screen`);
        assert.ok(
          hiddenSeg.p[2] >= rectWithExit.exitZ! - 1e-3,
          `${name}: cut off prematurely at z=${hiddenSeg.p[2]} < exitZ=${rectWithExit.exitZ}`,
        );
        const reenterSeg = d.segs.find(
          (s) => s.kind === "fly" && s.t0 >= hiddenSeg.t1 - 1e-3,
        );
        assert.ok(reenterSeg && reenterSeg.kind === "fly");
        assert.ok(
          reenterSeg.s.p[2] >= rectWithExit.exitZ!,
          `${name}: re-entered on-screen at z=${reenterSeg.s.p[2]} < exitZ=${rectWithExit.exitZ}`,
        );
      }
      const final = sample(EFFECTS.quickDrop, th, endOf("quickDrop", th));
      assert.equal(final.schedule.phase, "rest");
      assert.deepEqual(top(final), [4, 5]);
    });

    it(`failed throw (${name}): stays visible until past exitZ before ending gone`, () => {
      const rectWithExit: PlayBounds = {
        ...bounds,
        exitZ: bounds.maxZ + 3.8,
      };
      const th = throwOf("quickDrop", 29, null, [1, 1], {
        failedAt: 900,
        bounds: rectWithExit,
      });
      const plan = planFor(EFFECTS.quickDrop, th);
      for (const d of plan.dice) {
        const hiddenSeg = d.segs.find((s) => s.kind === "hidden");
        assert.ok(hiddenSeg, `${name}: failed die never hid`);
        assert.ok(
          hiddenSeg.p[2] >= rectWithExit.exitZ! - 1e-3,
          `${name}: failed die cut off prematurely at z=${hiddenSeg.p[2]} < exitZ=${rectWithExit.exitZ}`,
        );
      }
      assert.equal(schedule(EFFECTS.quickDrop, th, 20000).phase, "gone");
    });
  }
});
