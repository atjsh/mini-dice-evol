import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useMemo } from "react";

import { ThrowController } from "../dice/controller.ts";
import type { EffectId } from "../dice/effect.ts";
import { EFFECT_IDS, EFFECTS } from "../dice/effects/index.ts";
import type { Face } from "../dice/faces.ts";
import { schedule, type Throw } from "../dice/sampler.ts";
import { useI18n } from "../i18n/I18n.tsx";

const Scene3D = lazy(() => import("../dice/stage/Scene3D.tsx"));

interface Search {
  effect: EffectId;
  ts: number[];
  faces: [Face, Face];
  /** Reply delay in ms. */
  reply: number;
}

const noop = () => {};

/** One frozen frame of a throw. Used for screenshots and golden-frame parity checks (MD-0010). */
function Frame({ effect, t, th }: { effect: EffectId; t: number; th: Throw }) {
  const controller = useMemo(() => new ThrowController(), []);
  useEffect(() => controller.show(effect, th), [controller, effect, th]);
  const s = schedule(EFFECTS[effect], th, t);
  return (
    <figure className="w-56 shrink-0">
      <div className="h-48 overflow-hidden rounded-2xl bg-v1-bg">
        <Suspense>
          <Scene3D
            controller={controller}
            tier={2}
            restFaces={th.faces ?? [1, 1]}
            onCue={noop}
            frozenAt={t}
          />
        </Suspense>
      </div>
      <figcaption className="mt-1 text-center font-mono text-xs font-bold">
        {t} ms · {s.phase}
        {s.phase === "loop" ? ` L${s.level}` : ""}
      </figcaption>
    </figure>
  );
}

function Frames() {
  const { effect, ts, faces, reply } = Route.useSearch();
  const { t } = useI18n();
  const th = useMemo<Throw>(
    () => ({ seed: 11, energy: 1, resultAt: reply, faces, failedAt: null }),
    [faces, reply],
  );
  return (
    <div className="p-4" data-frames-ready>
      <h1 className="mb-3 text-lg font-semibold">
        {t(`effect.${effect}`)} · {faces.join(" + ")} · reply {reply} ms
      </h1>
      <div className="flex flex-wrap gap-3">
        {ts.map((ms) => (
          <Frame key={ms} effect={effect} t={ms} th={th} />
        ))}
      </div>
    </div>
  );
}

export const Route = createFileRoute("/frames")({
  validateSearch: (raw: Record<string, unknown>): Search => {
    const effect = EFFECT_IDS.includes(raw.effect as EffectId)
      ? (raw.effect as EffectId)
      : "cupSlam";
    const ts = String(raw.ts ?? "0,200,400,700,1100,1600")
      .split(",")
      .map(Number)
      .filter((n) => Number.isFinite(n));
    const f = String(raw.faces ?? "4,5")
      .split(",")
      .map(Number);
    const faces = [f[0] ?? 4, f[1] ?? 5].map((n) =>
      Math.min(6, Math.max(1, n)),
    ) as [Face, Face];
    const reply = Number(raw.reply ?? 60);
    return { effect, ts, faces, reply: Number.isFinite(reply) ? reply : 60 };
  },
  component: Frames,
});
