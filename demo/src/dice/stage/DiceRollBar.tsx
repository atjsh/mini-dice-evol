import { cn } from "cn";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";

import { useI18n } from "../../i18n/I18n.tsx";
import { useSettings } from "../../settings.ts";
import type { ThrowController } from "../controller.ts";
import { REST_YAW, type EffectId, type PlayBounds } from "../effect.ts";
import { orientationFor, type Face } from "../faces.ts";
import { fromEulerDeg, mul, type Quat, type Vec3 } from "../math.ts";
import type { Pose } from "../physics/plan.ts";
import type { Grab } from "../sampler.ts";
import { OVERLAY_HOLD_Y, type HoldState } from "./hold.ts";
import type { ClientProjector } from "./Scene3D.tsx";
import { useEffectiveTier } from "./useEffectiveTier.ts";

/** MD-0001 R7: 2 s minimum interval between rolls. */
const COOLDOWN_MS = 2000;
const ADAPTIVE_HOLD_MS = 150;

export interface DiceRollBarProps {
  controller: ThrowController;
  holdRef: RefObject<HoldState>;
  boundsRef: RefObject<PlayBounds>;
  projectorRef: RefObject<ClientProjector | null>;
  playPaneRef: RefObject<HTMLDivElement | null>;
  restFaces: [Face, Face];
  rollLocked: boolean;
  onBeforeStart: () => void;
  onLanded: (faces: [Face, Face], restPose: [Pose, Pose] | null) => void;
}

export function DiceRollBar({
  controller,
  holdRef,
  boundsRef,
  projectorRef,
  playPaneRef,
  restFaces,
  rollLocked,
  onBeforeStart,
  onLanded,
}: DiceRollBarProps) {
  const { t } = useI18n();
  const settings = useSettings();
  const { tier } = useEffectiveTier();
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [holding, setHolding] = useState(false);
  const [cooldownLeft, setCooldownLeft] = useState(0);

  const throwing = state?.status === "throwing";

  // Keep a live 100 ms tick only while cooling down so the button updates cleanly.
  useEffect(() => {
    if (!state || throwing) return;
    const update = () => {
      const rem = Math.max(
        0,
        COOLDOWN_MS - (performance.now() - state.startedAt),
      );
      setCooldownLeft(rem);
      return rem;
    };
    if (update() <= 0) return;
    const id = setInterval(() => {
      if (update() <= 0) clearInterval(id);
    }, 100);
    return () => {
      clearInterval(id);
      setCooldownLeft(0);
    };
  }, [state, throwing]);

  const ready = useCallback(() => {
    if (rollLocked || controller.busy) return false;
    const last = controller.state;
    return !(last && performance.now() - last.startedAt < COOLDOWN_MS);
  }, [controller, rollLocked]);

  /** Computes two side-by-side world poses right above the Roll button's screen center. */
  const buttonSpawnPoses = useCallback((): [Pose, Pose] => {
    const b = boundsRef.current;
    const el = buttonRef.current;
    let cx = b.kind === "rect" ? (b.minX + b.maxX) / 2 : 0;
    let cz = b.kind === "rect" ? b.maxZ - 0.75 : 2.2;
    if (el && projectorRef.current) {
      const r = el.getBoundingClientRect();
      const projected = projectorRef.current(
        r.left + r.width / 2,
        r.top - 8,
        0.5,
      );
      if (projected) {
        cx = projected[0];
        cz = projected[2];
      }
    }
    if (b.kind === "rect") {
      cx = Math.max(b.minX + 1.4, Math.min(b.maxX - 1.4, cx));
      cz = Math.max(b.minZ + 0.9, Math.min(b.maxZ - 0.55, cz));
    }
    return [0, 1].map((i) => ({
      p: [cx + (i ? 0.78 : -0.78), 0.5, cz + (i ? -0.06 : 0.06)] as Vec3,
      q: mul(fromEulerDeg([0, REST_YAW[i]!, 0]), orientationFor(restFaces[i]!)),
    })) as [Pose, Pose];
  }, [boundsRef, projectorRef, restFaces]);

  const startThrow = useCallback(
    (choice: EffectId, energy: number, held = false, grab?: Grab) => {
      if (!ready()) return;
      onBeforeStart();
      const spawn = buttonSpawnPoses();
      void controller
        .start({
          choice,
          energy,
          latency: settings.latency,
          forced: settings.faces,
          lowTier: tier <= 1,
          from: restFaces,
          rest: spawn,
          held,
          grab,
          bounds: boundsRef.current,
        })
        .then((faces) => {
          if (faces) onLanded(faces, controller.restPose());
        });
    },
    [
      ready,
      onBeforeStart,
      buttonSpawnPoses,
      controller,
      settings.latency,
      settings.faces,
      tier,
      restFaces,
      boundsRef,
      onLanded,
    ],
  );

  const toPaneNdc = useCallback(
    (clientX: number, clientY: number): [number, number] => {
      const pane = playPaneRef.current;
      if (!pane) return [0, 0];
      const r = pane.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return [0, 0];
      return [
        ((clientX - r.left) / r.width) * 2 - 1,
        -((clientY - r.top) / r.height) * 2 + 1,
      ];
    },
    [playPaneRef],
  );

  const beginGrab = useCallback(
    (clientX: number, clientY: number) => {
      if (!ready()) return;
      const h = holdRef.current;
      const spawn = buttonSpawnPoses();
      h.ndc = toPaneNdc(clientX, clientY);
      h.last = 0;
      h.at = null;
      h.rot = null;
      h.startedAt = performance.now();
      h.emergeFrom = [spawn[0].p, spawn[1].p];
      h.active = true;
      setHolding(true);
      startThrow("grabDrop", 1, true);
    },
    [ready, holdRef, buttonSpawnPoses, toPaneNdc, startThrow],
  );

  const releaseGrab = useCallback(() => {
    const h = holdRef.current;
    if (!h.active) return;
    h.active = false;
    setHolding(false);
    const spawn = buttonSpawnPoses();
    const fallbackAt: [Vec3, Vec3] = [
      [spawn[0].p[0], OVERLAY_HOLD_Y, spawn[0].p[2]],
      [spawn[1].p[0], OVERLAY_HOLD_Y, spawn[1].p[2]],
    ];
    const fallbackRot: [Quat, Quat] = [spawn[0].q, spawn[1].q];
    controller.release({
      at: h.at ?? fallbackAt,
      vel: h.vel,
      rot: h.rot ?? fallbackRot,
    });
  }, [holdRef, buttonSpawnPoses, controller]);

  // Pointer gesture tracking on the Roll button (supports adaptive, grabDrop, quickDrop, and button).
  const gestureRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startTime: number;
    lastY: number;
    lastTime: number;
    velY: number;
    holdTimer: ReturnType<typeof setTimeout> | null;
    grabbed: boolean;
  } | null>(null);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.pointerId) return;
      const now = performance.now();
      const dt = Math.max(1, now - g.lastTime);
      g.velY = (g.lastY - e.clientY) / (dt / 1000);
      g.lastY = e.clientY;
      g.lastTime = now;
      if (g.grabbed) {
        holdRef.current.ndc = toPaneNdc(e.clientX, e.clientY);
      }
    };

    const finishGesture = (e: PointerEvent, cancelled: boolean) => {
      const g = gestureRef.current;
      if (!g || e.pointerId !== g.pointerId) return;
      if (g.holdTimer) clearTimeout(g.holdTimer);
      gestureRef.current = null;
      if (g.grabbed) {
        releaseGrab();
        return;
      }
      if (cancelled) return;
      const dy = g.startY - e.clientY;
      const energy =
        dy >= 24 ? 0.8 + Math.min(0.5, Math.abs(g.velY) / 3600) : 1;
      startThrow("quickDrop", energy);
    };

    const onUp = (e: PointerEvent) => finishGesture(e, false);
    const onCancel = (e: PointerEvent) => finishGesture(e, true);

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
    };
  }, [holdRef, toPaneNdc, releaseGrab, startThrow]);

  // Global keyboard shortcut (Space / Enter / ArrowUp) when not typing in an input or modal.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key !== " " && e.key !== "Enter" && e.key !== "ArrowUp") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.tagName === "BUTTON" ||
          target.isContentEditable ||
          target.closest('[role="dialog"]'))
      ) {
        return;
      }
      if (!ready()) return;
      e.preventDefault();
      startThrow("quickDrop", 1);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ready, startThrow]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (settings.throwInput === "button") return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    if (!ready()) return;

    const now = performance.now();
    if (settings.throwInput === "grabDrop") {
      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: now,
        lastY: e.clientY,
        lastTime: now,
        velY: 0,
        holdTimer: null,
        grabbed: true,
      };
      beginGrab(e.clientX, e.clientY);
      return;
    }

    if (settings.throwInput === "quickDrop") {
      gestureRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        startTime: now,
        lastY: e.clientY,
        lastTime: now,
        velY: 0,
        holdTimer: null,
        grabbed: false,
      };
      return;
    }

    // Adaptive: quick tap/swipe → Quick Drop; hold >= 150ms → Grab & Drop.
    const g = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: now,
      lastY: e.clientY,
      lastTime: now,
      velY: 0,
      holdTimer: null as ReturnType<typeof setTimeout> | null,
      grabbed: false,
    };
    g.holdTimer = setTimeout(() => {
      if (gestureRef.current !== g || !ready()) return;
      g.grabbed = true;
      g.holdTimer = null;
      beginGrab(g.startX, g.lastY);
    }, ADAPTIVE_HOLD_MS);
    gestureRef.current = g;
  };

  const handleClick = () => {
    if (settings.throwInput !== "button") return;
    startThrow("quickDrop", 1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowUp") {
      if (!ready()) return;
      e.preventDefault();
      if (!e.repeat) startThrow("quickDrop", 1);
    }
  };

  const cooling = !throwing && !rollLocked && cooldownLeft > 0;
  const disabled = (throwing && !holding) || rollLocked || cooling;

  const label = holding
    ? t("roll.letGo")
    : throwing
      ? t("roll.rolling")
      : rollLocked
        ? t("roll.locked")
        : cooling
          ? t("roll.cooldown", { seconds: Math.ceil(cooldownLeft / 1000) })
          : settings.throwInput === "grabDrop"
            ? t("roll.hold")
            : t("roll.button");

  return (
    <button
      ref={buttonRef}
      type="button"
      onPointerDown={handlePointerDown}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      aria-disabled={disabled}
      style={{
        touchAction: settings.throwInput === "button" ? "manipulation" : "none",
      }}
      className={cn(
        "min-h-[68px] w-full max-w-2xl shrink-0 cursor-pointer rounded-2xl px-5 py-5 text-lg font-semibold transition-all duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 sm:min-h-[76px] sm:py-6 md:min-h-[84px] md:py-7 md:text-2xl",
        holding
          ? "scale-[0.99] bg-blue-700 text-white shadow-inner"
          : disabled
            ? "cursor-default bg-muted text-muted-foreground"
            : "bg-minidice-blue text-white shadow-sm hover:bg-blue-500 active:scale-[0.98]",
      )}
    >
      {label}
    </button>
  );
}
