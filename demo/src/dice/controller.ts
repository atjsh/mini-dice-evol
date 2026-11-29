import { requestRoll } from "../mock/server.ts";
import type { EffectId, PlayBounds } from "./effect.ts";
import { EFFECTS, pickRandom, type EffectChoice } from "./effects/index.ts";
import type { Face } from "./faces.ts";
import type { Pose } from "./physics/plan.ts";
import { sample, schedule, type Grab, type Throw } from "./sampler.ts";

export interface ActiveThrow {
  id: number;
  effect: EffectId;
  th: Throw;
  /** performance.now() when the gesture ended. */
  startedAt: number;
  status: "throwing" | "landed" | "failed";
}

export interface ThrowOptions {
  choice: EffectChoice;
  energy: number;
  latency: number | "fail";
  forced: [Face, Face] | null;
  lowTier: boolean;
  /** The faces showing now. */
  from?: [Face, Face];
  /** Where and how the dice lie now (after a physical throw, anywhere on the felt). */
  rest?: [Pose, Pose];
  /** Grab & Drop: where the dice were let go and how fast they were moving. */
  grab?: Grab;
  /**
   * Grab & Drop: the press starts the throw (and sends the request); the dice stay in the
   * hand until `release`.
   */
  held?: boolean;
  /** Arena bounds; defaults to circular tray when omitted. */
  bounds?: PlayBounds;
}

type Listener = () => void;

/**
 * One dice stage's state. The animation starts at once; the faces arrive later from the mock
 * server, and the sampler steers the landing onto them (MD-0010).
 */
export class ThrowController {
  private current: ActiveThrow | null = null;
  private listeners = new Set<Listener>();
  private history: EffectId[] = [];
  private nextId = 1;
  private waiters = new Map<number, (faces: [Face, Face] | null) => void>();

  get state(): ActiveThrow | null {
    return this.current;
  }

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };

  getSnapshot = () => this.current;

  private emit() {
    for (const l of this.listeners) l();
  }

  private upcoming: { choice: EffectChoice; id: EffectId } | null = null;

  /**
   * The effect the next throw will use. Random is decided here, before the gesture, so the
   * stage knows whether a press should pick the dice up (Grab & Drop).
   */
  peek(choice: EffectChoice, lowTier: boolean): EffectId {
    if (choice !== "random") return choice;
    if (this.upcoming?.choice !== choice)
      this.upcoming = {
        choice,
        id: pickRandom(this.history, (Math.random() * 2 ** 31) | 0, lowTier),
      };
    return this.upcoming.id;
  }

  get busy(): boolean {
    return this.current?.status === "throwing";
  }

  /** Starts a throw. Resolves with the faces once the dice have landed, or null if it failed. */
  start(opts: ThrowOptions): Promise<[Face, Face] | null> {
    if (this.busy) return Promise.resolve(null);
    const seed = (Math.random() * 2 ** 31) | 0;
    const effect = this.peek(opts.choice, opts.lowTier);
    this.upcoming = null;
    this.history = [...this.history.slice(-5), effect];
    const id = this.nextId++;
    const startedAt = performance.now();
    this.current = {
      id,
      effect,
      startedAt,
      status: "throwing",
      th: {
        seed,
        energy: Math.min(1.3, Math.max(0.7, opts.energy)),
        resultAt: null,
        faces: null,
        failedAt: null,
        from: opts.from,
        rest: opts.rest,
        grab: opts.grab,
        releasedAt: opts.held ? null : undefined,
        bounds: opts.bounds,
      },
    };
    this.emit();
    requestRoll(seed, opts.latency, opts.forced).then(
      ({ faces }) =>
        this.patch(id, { resultAt: performance.now() - startedAt, faces }),
      () => this.patch(id, { failedAt: performance.now() - startedAt }),
    );
    return new Promise((resolve) => this.waiters.set(id, resolve));
  }

  private patch(id: number, th: Partial<Throw>) {
    if (this.current?.id !== id) return;
    this.current = { ...this.current, th: { ...this.current.th, ...th } };
    this.emit();
  }

  /** Grab & Drop: the held dice are let go, where they are and as they move. */
  release(grab: Grab) {
    const c = this.current;
    if (!c || c.status !== "throwing" || c.th.releasedAt !== null) return;
    this.patch(c.id, { grab, releasedAt: performance.now() - c.startedAt });
  }

  /** When the dice left the hand (ms since the throw began), or null while held. */
  released(): number | null {
    const c = this.current;
    if (!c) return null;
    return c.th.releasedAt === undefined ? 0 : c.th.releasedAt;
  }

  /** Shows a given throw without the server (frame captures and golden-frame tests). */
  show(effect: EffectId, th: Throw) {
    this.current = {
      id: this.nextId++,
      effect,
      th,
      startedAt: performance.now(),
      status: "throwing",
    };
    this.emit();
  }

  /** Where and how the dice lie after the current throw landed, or null. */
  restPose(): [Pose, Pose] | null {
    const c = this.current;
    if (!c || c.status !== "landed") return null;
    const effect = EFFECTS[c.effect];
    const end = schedule(effect, c.th, Infinity).landingEndsAt;
    if (end === null) return null;
    const f = sample(effect, c.th, end + 1);
    return [
      { p: f.nodes.die0.position, q: f.dice[0] },
      { p: f.nodes.die1.position, q: f.dice[1] },
    ];
  }

  /** Called by the renderer every frame; finishes the throw once its landing has played. */
  tick(now: number) {
    const c = this.current;
    if (!c || c.status !== "throwing") return;
    const s = schedule(EFFECTS[c.effect], c.th, now - c.startedAt);
    if (s.phase === "rest" || s.phase === "gone") {
      const landed = s.phase === "rest";
      this.current = { ...c, status: landed ? "landed" : "failed" };
      this.emit();
      this.waiters.get(c.id)?.(landed ? c.th.faces : null);
      this.waiters.delete(c.id);
    }
  }
}
