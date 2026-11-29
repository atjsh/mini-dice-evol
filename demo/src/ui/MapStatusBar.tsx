import { cn } from "cn";
import { gsap } from "gsap";
import { useEffect, useRef } from "react";

import { useI18n, type MessageKey } from "../i18n/I18n.tsx";
import { BOARD } from "../mock/board.ts";
import { useReducedMotion } from "../settings.ts";

/** V1's typographic horizontal stop strip: bold current stop + "+1", "+2", ... with vertical dividers. */
export function MapStatusBar({ position }: { position: number }) {
  const { t } = useI18n();
  const reduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);
  const prevPos = useRef(position);

  useEffect(() => {
    const el = trackRef.current;
    if (!el || prevPos.current === position) return;
    prevPos.current = position;
    if (reduced) return;
    gsap.fromTo(
      el,
      { x: 42 },
      { x: 0, duration: 0.42, ease: "power3.out", overwrite: true },
    );
  }, [position, reduced]);

  const stops = Array.from(
    { length: BOARD.length },
    (_, offset) => (position + offset) % BOARD.length,
  );

  return (
    <div className="relative w-full max-w-5xl overflow-x-auto rounded-2xl border border-border bg-card/85 px-3 py-2 shadow-2xs select-none md:px-4 md:py-2.5">
      <div ref={trackRef} className="flex items-center">
        {stops.map((stopIdx, offset) => (
          <div
            key={`${position}-${offset}`}
            className={cn(
              "shrink-0 pr-3 text-left whitespace-nowrap md:pr-4",
              offset < stops.length - 1
                ? "mr-3 border-r border-border md:mr-4"
                : "",
            )}
          >
            <div
              className={cn(
                "leading-tight tracking-tight",
                offset === 0
                  ? "text-sm font-extrabold text-foreground md:text-base"
                  : "text-sm font-semibold text-muted-foreground md:text-base",
              )}
            >
              {t(`stop.${stopIdx}` as MessageKey)}
            </div>
            <div
              className={cn(
                "mt-0.5 text-[11px] leading-none",
                offset === 0
                  ? "font-bold text-minidice-red"
                  : "text-muted-foreground/75",
              )}
            >
              {offset === 0 ? t("map.now") : t("map.ahead", { count: offset })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
