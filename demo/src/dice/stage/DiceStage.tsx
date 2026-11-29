import { gsap } from "gsap";
import { Observer } from "gsap/Observer";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { useI18n } from "../../i18n/I18n.tsx";
import { useReducedMotion, useSettings } from "../../settings.ts";
import type { ThrowController } from "../controller.ts";
import { REST, REST_YAW } from "../effect.ts";
import { EFFECTS } from "../effects/index.ts";
import { orientationFor, type Face } from "../faces.ts";
import { fromEulerDeg, mul, type Quat, type Vec3 } from "../math.ts";
import type { Pose } from "../physics/plan.ts";
import { ESCALATE_AT, STILL_ROLLING_AT, type Grab } from "../sampler.ts";
import Dice2D from "./Dice2D.tsx";
import { createHold } from "./hold.ts";
import type { StageStats } from "./Scene3D.tsx";
import { useEffectiveTier } from "./useEffectiveTier.ts";

gsap.registerPlugin(Observer);

// three.js and react-three-fiber load only when a 3D tier is used.
const Scene3D = lazy(() => import("./Scene3D.tsx"));

export interface StageProps {
  controller: ThrowController;
  /** Called for every cue an effect emits, e.g. "slam" or "clack". */
  onCue?: (name: string, level: number) => void;
  /** Called when the dice have landed, with the server's faces. */
  onLanded?: (faces: [Face, Face]) => void;
  showStats?: boolean;
  className?: string;
}

/** MD-0001 R7, checked again by Intake from the receipt (MD-0005). */
const COOLDOWN_MS = 2000;

export function DiceStage({
  controller,
  onCue,
  onLanded,
  showStats,
  className,
}: StageProps) {
  const { t } = useI18n();
  const settings = useSettings();
  const reduced = useReducedMotion();
  const { tier } = useEffectiveTier();
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const root = useRef<HTMLDivElement>(null);
  // Grab & Drop: the pointer while the dice are held, read by the renderer every frame.
  const hold = useRef(createHold());
  const [holding, setHolding] = useState(false);
  const [restFaces, setRestFaces] = useState<[Face, Face]>([5, 3]);
  // Where the dice lie: a physical throw ends anywhere on the felt.
  const [rest, setRest] = useState<[Pose, Pose] | null>(null);
  const [stats, setStats] = useState<StageStats | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const throwing = state?.status === "throwing";
  // The effect of the next throw. Random is decided before the press (controller.peek), so
  // the stage knows whether pressing picks the dice up.
  const upcoming = throwing
    ? state.effect
    : controller.peek(settings.effect, tier <= 1);
  const held = EFFECTS[upcoming].held === true;

  const ready = useCallback(() => {
    if (controller.busy) return false;
    // R7: the next roll opens no sooner than 2 s after the previous one reached Intake.
    const last = controller.state;
    return !(last && performance.now() - last.startedAt < COOLDOWN_MS);
  }, [controller]);

  const start = useCallback(
    (energy: number, grab?: Grab, held = false) => {
      if (!ready()) return;
      void controller
        .start({
          choice: settings.effect,
          energy,
          latency: settings.latency,
          forced: settings.faces,
          lowTier: tier <= 1,
          from: restFaces,
          rest: rest ?? undefined,
          held,
          grab,
        })
        .then((faces) => {
          if (faces) {
            setRestFaces(faces);
            setRest(controller.restPose());
            onLanded?.(faces);
          }
        });
    },
    [
      controller,
      ready,
      restFaces,
      rest,
      settings.effect,
      settings.latency,
      settings.faces,
      tier,
      onLanded,
    ],
  );

  // The gesture handler reads the latest of these, so it subscribes once: re-subscribing in
  // the middle of a hold would lose the press, and the dice would never be let go.
  const latest = useRef({
    start,
    ready,
    effect: settings.effect,
    tier,
    rest,
    restFaces,
  });
  useEffect(() => {
    latest.current = {
      start,
      ready,
      effect: settings.effect,
      tier,
      rest,
      restFaces,
    };
  });

  // Two gestures, both read by GSAP's Observer:
  // - swipe up (touch) or drag up (mouse); speed sets the energy, never the result;
  // - Grab & Drop: press to pick the dice up, move them, let go and they fall.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const h = hold.current;
    const toNdc = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      h.ndc = [
        ((x - r.left) / r.width) * 2 - 1,
        -((y - r.top) / r.height) * 2 + 1,
      ];
    };
    // Where the dice lie now (the last rest, or the default spots).
    const lying = () => {
      const { rest, restFaces } = latest.current;
      return {
        at: [0, 1].map((i) => rest?.[i]?.p ?? REST[i]!) as [Vec3, Vec3],
        rot: [0, 1].map(
          (i) =>
            rest?.[i]?.q ??
            mul(
              fromEulerDeg([0, REST_YAW[i]!, 0]),
              orientationFor(restFaces[i]!),
            ),
        ) as [Quat, Quat],
      };
    };
    // Let go: thrown from where the spring holds the dice, as they move.
    const letGo = () => {
      h.active = false;
      setHolding(false);
      controller.release({
        // Let go before the first held frame: from where the dice lie.
        at: h.at ?? lying().at,
        vel: h.vel,
        rot: h.rot ?? lying().rot,
      });
    };
    const cancel = () => {
      if (h.active) letGo();
    };
    el.addEventListener("pointercancel", cancel);
    const obs = Observer.create({
      target: el,
      type: "touch,pointer",
      dragMinimum: 2,
      onPress: (self) => {
        const { start, ready, effect, tier } = latest.current;
        if (!ready()) return;
        if (!EFFECTS[controller.peek(effect, tier <= 1)].held) return;
        toNdc(self.x ?? 0, self.y ?? 0);
        h.last = 0;
        h.at = null;
        h.rot = null;
        h.active = true;
        setHolding(true);
        // Any release throws, so the press commits: the request goes out now (MD-0010).
        start(1, undefined, true);
      },
      onDrag: (self) => {
        if (h.active) toNdc(self.x ?? 0, self.y ?? 0);
      },
      onRelease: (self) => {
        if (h.active) {
          letGo();
          return;
        }
        // Observer reports touch and pointer movement like scrolling, so the swipe is judged
        // on release: the finger travelled up by at least 40 px.
        if ((self.startY ?? 0) - (self.y ?? 0) < 40) return;
        latest.current.start(
          0.7 + Math.min(0.6, Math.abs(self.velocityY) / 4000),
        );
      },
    });
    return () => {
      obs.kill();
      el.removeEventListener("pointercancel", cancel);
      h.active = false;
    };
  }, [controller]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") {
      e.preventDefault();
      // A key press picks held dice up and lets go (no grab: the lift is planned).
      if (!e.repeat) start(1);
    }
  };

  // Captions while waiting: louder at 1.5 s and 4 s, "still rolling" at 8 s.
  useEffect(() => {
    if (!throwing || !state) return;
    const id = setInterval(() => {
      // From the moment the dice left the hand (a held throw waits for it).
      const released = controller.released();
      setElapsed(
        released === null ? 0 : performance.now() - state.startedAt - released,
      );
    }, 200);
    return () => {
      clearInterval(id);
      setElapsed(0);
    };
  }, [throwing, state, controller]);

  const handleCue = useCallback(
    (name: string, level: number) => {
      if (!reduced && ["slam", "land", "snap", "clack"].includes(name))
        navigator.vibrate?.(name === "slam" ? 30 : 12);
      onCue?.(name, level);
    },
    [onCue, reduced],
  );

  const landed = state?.status === "landed" && state.th.faces;
  const failed = state?.status === "failed";
  const caption = throwing
    ? elapsed > STILL_ROLLING_AT
      ? t("caption.stillRolling")
      : elapsed > ESCALATE_AT[1]
        ? t("caption.escalate2")
        : elapsed > ESCALATE_AT[0]
          ? t("caption.escalate1")
          : null
    : failed
      ? t("caption.fizzle")
      : null;

  return (
    <div
      ref={root}
      tabIndex={0}
      role="button"
      aria-label={held ? t("roll.hold") : t("roll.swipe")}
      onKeyDown={onKey}
      className={`relative overflow-hidden rounded-2xl bg-v1-bg ring-1 ring-white/10 outline-none select-none focus-visible:ring-3 focus-visible:ring-v1-blue/60 ${className ?? ""}`}
      style={{ touchAction: "none" }}
    >
      <div className="absolute inset-0">
        {tier === 0 ? (
          <Dice2D
            controller={controller}
            restFaces={restFaces}
            reduced={reduced}
          />
        ) : (
          <Suspense
            fallback={
              <Dice2D
                controller={controller}
                restFaces={restFaces}
                reduced={reduced}
              />
            }
          >
            <Scene3D
              controller={controller}
              tier={tier}
              restFaces={restFaces}
              rest={rest}
              onCue={handleCue}
              hold={hold}
              onStats={showStats ? setStats : undefined}
            />
          </Suspense>
        )}
      </div>

      {caption ? (
        <p
          className={`absolute inset-x-0 text-center text-sm font-medium text-v1-dim ${showStats ? "top-11" : "top-3"}`}
          aria-live="polite"
        >
          {caption}
        </p>
      ) : null}

      {landed ? (
        <p
          key={state.id}
          className="pop absolute inset-x-0 top-12 text-center text-3xl font-bold text-v1-text"
        >
          {t("roll.total", { total: state.th.faces![0] + state.th.faces![1] })}
        </p>
      ) : null}
      <p className="sr-only" aria-live="assertive">
        {landed
          ? t("roll.announce", { a: state.th.faces![0], b: state.th.faces![1] })
          : ""}
      </p>

      {/* V1's roll button, now the label of the swipe target. */}
      <div className="pointer-events-none absolute inset-x-3 bottom-3 text-center">
        <p
          className={`rounded-xl py-2.5 text-sm font-semibold text-white ${throwing && !holding ? "bg-v1-lock" : "bg-v1-blue"}`}
        >
          {/* A held throw has begun at the press, but the dice are still in the hand. */}
          {holding
            ? t("roll.letGo")
            : throwing
              ? t("roll.rolling")
              : held
                ? t("roll.hold")
                : t("roll.swipe")}
        </p>
        <p className="mt-1 text-xs text-v1-dim pointer-coarse:hidden">
          {t("roll.keys")}
        </p>
      </div>

      {showStats ? (
        <div className="absolute top-3 right-3 rounded-lg bg-white/10 px-2 py-1 font-mono text-[11px] text-v1-dim">
          T{tier} · {t(`effect.${state?.effect ?? upcoming}`)}
          {stats
            ? ` · ${t("stats.fps", { fps: stats.fps })} · ${t("stats.draws", { draws: stats.draws })}`
            : ""}
        </div>
      ) : null}
    </div>
  );
}
