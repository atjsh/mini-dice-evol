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
import { EFFECTS } from "../effects/index.ts";
import type { Face } from "../faces.ts";
import { ESCALATE_AT, STILL_ROLLING_AT } from "../sampler.ts";
import Dice2D, { DieFace } from "./Dice2D.tsx";
import type { StageStats } from "./Scene3D.tsx";
import { useEffectiveTier } from "./useEffectiveTier.ts";

gsap.registerPlugin(Observer);

// three.js and react-three-fiber load only when a 3D tier is used.
const Scene3D = lazy(() => import("./Scene3D.tsx"));

export interface StageProps {
  controller: ThrowController;
  /** Called for every cue an effect emits, e.g. "feed:lump" for Under the Feed. */
  onCue?: (name: string, level: number) => void;
  /** Called when the dice have landed, with the server's faces. */
  onLanded?: (faces: [Face, Face]) => void;
  showStats?: boolean;
  className?: string;
}

/** MD-0001 R7, checked again by Intake from the receipt (MD-0005). */
const COOLDOWN_MS = 2000;

const COUNCIL_LINES = [
  "council.line.0",
  "council.line.1",
  "council.line.2",
  "council.line.3",
  "council.line.4",
] as const;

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
  const [restFaces, setRestFaces] = useState<[Face, Face]>([5, 3]);
  const [stats, setStats] = useState<StageStats | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [council, setCouncil] = useState<{
    open: boolean;
    line: number;
    argue: boolean;
    stamp: [Face, Face] | null;
  }>({
    open: false,
    line: 0,
    argue: false,
    stamp: null,
  });
  const throwing = state?.status === "throwing";

  const start = useCallback(
    (energy: number) => {
      if (controller.busy) return;
      // R7: the next roll opens no sooner than 2 s after the previous one reached Intake.
      const last = controller.state;
      if (last && performance.now() - last.startedAt < COOLDOWN_MS) return;
      setCouncil({ open: false, line: 0, argue: false, stamp: null });
      void controller
        .start({
          choice: settings.effect,
          energy,
          latency: settings.latency,
          forced: settings.faces,
          lowTier: tier <= 1,
          from: restFaces,
        })
        .then((faces) => {
          if (faces) {
            setRestFaces(faces);
            onLanded?.(faces);
          }
        });
    },
    [
      controller,
      restFaces,
      settings.effect,
      settings.latency,
      settings.faces,
      tier,
      onLanded,
    ],
  );

  // Swipe up (touch), drag up (mouse); speed sets the energy, never the result.
  useEffect(() => {
    if (!root.current) return;
    // Observer reports touch and pointer movement like scrolling, so the swipe is judged
    // on release: the finger travelled up by at least 40 px.
    const obs = Observer.create({
      target: root.current,
      type: "touch,pointer",
      dragMinimum: 6,
      onRelease: (self) => {
        if ((self.startY ?? 0) - (self.y ?? 0) < 40) return;
        start(0.7 + Math.min(0.6, Math.abs(self.velocityY) / 4000));
      },
    });
    return () => obs.kill();
  }, [start]);

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") {
      e.preventDefault();
      start(1);
    }
  };

  // Captions while waiting: louder at 1.5 s and 4 s, "still rolling" at 8 s.
  useEffect(() => {
    if (!throwing || !state) return;
    const id = setInterval(
      () => setElapsed(performance.now() - state.startedAt),
      200,
    );
    return () => {
      clearInterval(id);
      setElapsed(0);
    };
  }, [throwing, state]);

  const handleCue = useCallback(
    (name: string, level: number) => {
      if (name === "council:open") setCouncil((c) => ({ ...c, open: true }));
      if (name === "council:line")
        setCouncil((c) => ({ ...c, line: c.line + 1, argue: false }));
      if (name === "council:argue") setCouncil((c) => ({ ...c, argue: true }));
      if (name === "council:stamp")
        setCouncil((c) => ({
          ...c,
          stamp: controller.state?.th.faces ?? null,
        }));
      if (name === "council:close" || name === "council:fizzle")
        setTimeout(() => setCouncil((c) => ({ ...c, open: false })), 500);
      if (!reduced && ["slam", "land", "snap", "clack"].includes(name))
        navigator.vibrate?.(name === "slam" ? 30 : 12);
      onCue?.(name, level);
    },
    [controller, onCue, reduced],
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
      aria-label={t("roll.swipe")}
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
              onCue={handleCue}
              onStats={showStats ? setStats : undefined}
            />
          </Suspense>
        )}
      </div>

      {council.open ? (
        <div className="absolute top-3 left-3 w-56 rounded-xl bg-v1-card p-3 text-v1-text shadow-lg ring-1 ring-white/10">
          <p className="text-xs font-semibold tracking-wider text-v1-meta uppercase">
            {t("council.title")}
          </p>
          <p className="mt-1 min-h-10 text-sm text-v1-text">
            {council.stamp
              ? null
              : council.argue
                ? t("council.argue")
                : t(COUNCIL_LINES[council.line % COUNCIL_LINES.length]!)}
          </p>
          {council.stamp ? (
            <div className="mt-1 flex items-center gap-2">
              <span className="rotate-[-8deg] rounded-md border-2 border-v1-loss px-2 py-0.5 text-xs font-bold text-v1-loss uppercase">
                {t("council.stamp", {
                  a: council.stamp[0],
                  b: council.stamp[1],
                })}
              </span>
              <DieFace value={council.stamp[0]} size={22} />
              <DieFace value={council.stamp[1]} size={22} />
            </div>
          ) : null}
        </div>
      ) : null}

      {caption ? (
        <p
          className="absolute inset-x-0 top-3 text-center text-sm font-medium text-v1-dim"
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
          className={`rounded-xl py-2.5 text-sm font-semibold text-white ${throwing ? "bg-v1-lock" : "bg-v1-blue"}`}
        >
          {throwing ? t("roll.rolling") : t("roll.swipe")}
        </p>
        <p className="mt-1 text-xs text-v1-dim pointer-coarse:hidden">
          {t("roll.keys")}
        </p>
      </div>

      {showStats ? (
        <div className="absolute top-3 right-3 rounded-lg bg-white/10 px-2 py-1 font-mono text-[11px] text-v1-dim">
          T{tier} ·{" "}
          {state
            ? t(`effect.${state.effect}`)
            : t(`effect.${EFFECTS.quickDrop.id}`)}
          {stats
            ? ` · ${t("stats.fps", { fps: stats.fps })} · ${t("stats.draws", { draws: stats.draws })}`
            : ""}
        </div>
      ) : null}
    </div>
  );
}
