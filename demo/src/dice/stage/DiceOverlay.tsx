import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";

import { useI18n } from "../../i18n/I18n.tsx";
import { useReducedMotion, useSettings } from "../../settings.ts";
import { Spinner } from "../../ui-kit/components/spinner.tsx";
import { useTheme } from "../../ui-kit/hooks/use-theme.ts";
import type { ThrowController } from "../controller.ts";
import type { PlayBounds } from "../effect.ts";
import type { Face } from "../faces.ts";
import type { Pose } from "../physics/plan.ts";
import Dice2D from "./Dice2D.tsx";
import type { HoldState } from "./hold.ts";
import type { ClientProjector, ShrinkAnim, StageStats } from "./Scene3D.tsx";
import { useEffectiveTier } from "./useEffectiveTier.ts";

// three.js and react-three-fiber load only when a 3D tier is used.
const Scene3D = lazy(() => import("./Scene3D.tsx"));

export interface DiceOverlayProps {
  controller: ThrowController;
  holdRef: RefObject<HoldState>;
  boundsRef: RefObject<PlayBounds>;
  projectorRef: RefObject<ClientProjector | null>;
  shrinkTargetRef: RefObject<ShrinkAnim | null>;
  restFaces: [Face, Face];
  restPose: [Pose, Pose] | null;
  visibleIdle: boolean;
  dockInsetPx: number;
  topInsetPx: number;
}

function useResolvedDark(): boolean {
  const { theme } = useTheme();
  const [systemDark, setSystemDark] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : true,
  );

  useEffect(() => {
    if (theme !== "system" || typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => setSystemDark(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  if (theme === "dark") return true;
  if (theme === "light") return false;
  return systemDark;
}

export function DiceOverlay({
  controller,
  holdRef,
  boundsRef,
  projectorRef,
  shrinkTargetRef,
  restFaces,
  restPose,
  visibleIdle,
  dockInsetPx,
  topInsetPx,
}: DiceOverlayProps) {
  const { t } = useI18n();
  const settings = useSettings();
  const reduced = useReducedMotion();
  const isDark = useResolvedDark();
  const { tier } = useEffectiveTier();
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const [stats, setStats] = useState<StageStats | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [dismissedFailedId, setDismissedFailedId] = useState<number | null>(
    null,
  );

  const throwing = state?.status === "throwing";
  const failed = state?.status === "failed";
  const failedId = failed ? state.id : null;
  const landed = state?.status === "landed" && state.th.faces;

  useEffect(() => {
    if (failedId === null) return;
    const id = setTimeout(() => setDismissedFailedId(failedId), 3500);
    return () => clearTimeout(id);
  }, [failedId]);

  useEffect(() => {
    if (!throwing || !state) return;
    const id = setInterval(() => {
      const released = controller.released();
      setElapsed(
        released === null ? 0 : performance.now() - state.startedAt - released,
      );
    }, 250);
    return () => {
      clearInterval(id);
      setElapsed(0);
    };
  }, [throwing, state, controller]);

  const handleCue = useCallback(
    (name: string) => {
      if (
        settings.haptics &&
        !reduced &&
        ["slam", "land", "snap", "clack"].includes(name)
      ) {
        navigator.vibrate?.(name === "slam" ? 28 : 10);
      }
    },
    [settings.haptics, reduced],
  );

  const waitingSlow = throwing && elapsed > 2600;
  const showFailed = failed && failedId !== dismissedFailedId;
  const caption = waitingSlow
    ? t("caption.stillRolling")
    : showFailed
      ? t("caption.failed")
      : null;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden select-none"
      aria-hidden={false}
    >
      {tier === 0 ? (
        throwing || visibleIdle ? (
          <div
            className="absolute inset-x-0 flex justify-center"
            style={{ bottom: dockInsetPx + 24 }}
          >
            <div className="rounded-3xl bg-[var(--surface-popover)] px-6 py-4 shadow-lg ring-1 ring-border backdrop-blur-md">
              <Dice2D
                controller={controller}
                restFaces={restFaces}
                reduced={reduced}
              />
            </div>
          </div>
        ) : null
      ) : (
        <Suspense fallback={null}>
          <Scene3D
            mode="overlay"
            controller={controller}
            tier={tier}
            restFaces={restFaces}
            rest={restPose}
            onCue={handleCue}
            hold={holdRef}
            boundsRef={boundsRef}
            projectorRef={projectorRef}
            shrinkTargetRef={shrinkTargetRef}
            visibleIdle={visibleIdle}
            dockInsetPx={dockInsetPx}
            topInsetPx={topInsetPx}
            isDark={isDark}
            onStats={settings.debug ? setStats : undefined}
          />
        </Suspense>
      )}

      {caption ? (
        <div
          className="absolute inset-x-0 flex justify-center"
          style={{ top: topInsetPx + 14 }}
          aria-live="polite"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-popover)] px-3.5 py-1 text-xs font-medium text-popover-foreground shadow-sm ring-1 ring-border backdrop-blur-md">
            {waitingSlow ? <Spinner className="size-3" /> : null}
            {caption}
          </span>
        </div>
      ) : null}

      <p className="sr-only" aria-live="assertive">
        {landed
          ? t("roll.announce", {
              a: state.th.faces![0],
              b: state.th.faces![1],
            })
          : ""}
      </p>

      {settings.debug ? (
        <div
          className="absolute right-3 rounded-xl bg-[var(--surface-popover)] px-2.5 py-1 font-mono text-[11px] text-muted-foreground shadow-sm ring-1 ring-border backdrop-blur-sm"
          style={{ top: topInsetPx + 10 }}
        >
          T{tier} · {t(`settings.input.${settings.throwInput}`)}
          {stats
            ? ` · ${t("stats.fps", { fps: stats.fps })} · ${t("stats.draws", { draws: stats.draws })}`
            : ""}
        </div>
      ) : null}
    </div>
  );
}
