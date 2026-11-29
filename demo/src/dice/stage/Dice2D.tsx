import { gsap } from "gsap";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import type { ThrowController } from "../controller.ts";
import type { Face } from "../faces.ts";
import { MIN_DWELL } from "../sampler.ts";

const PIPS: Record<Face, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 25],
    [72, 25],
    [28, 50],
    [72, 50],
    [28, 75],
    [72, 75],
  ],
};

export function DieFace({ value, size = 64 }: { value: Face; size?: number }) {
  const id = useId();
  const bodyId = `${id}-body`;
  const rimId = `${id}-rim`;
  const pipId = `${id}-pip`;
  const red = value === 1;
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden
      className="drop-shadow-[0_2px_5px_rgba(15,23,42,0.22)]"
    >
      <defs>
        <linearGradient id={bodyId} x1="12%" y1="6%" x2="88%" y2="94%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="58%" stopColor="#f8fafd" />
          <stop offset="100%" stopColor="#ebeff6" />
        </linearGradient>
        <linearGradient id={rimId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#ffffff" stopOpacity="0.15" />
          <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.35" />
        </linearGradient>
        <radialGradient id={pipId} cx="46%" cy="42%" r="58%">
          {red ? (
            <>
              <stop offset="0%" stopColor="#d71f17" />
              <stop offset="72%" stopColor="#ff3b30" />
              <stop offset="100%" stopColor="#e53026" />
            </>
          ) : (
            <>
              <stop offset="0%" stopColor="#1d1d1f" />
              <stop offset="75%" stopColor="#262629" />
              <stop offset="100%" stopColor="#323236" />
            </>
          )}
        </radialGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="22"
        fill={`url(#${bodyId})`}
        stroke="#0f172a"
        strokeOpacity="0.11"
        strokeWidth="2"
      />
      <rect
        x="6.5"
        y="6.5"
        width="87"
        height="87"
        rx="19.5"
        fill="none"
        stroke={`url(#${rimId})`}
        strokeWidth="2"
      />
      {PIPS[value].map(([x, y]) => {
        const r = red ? 12.2 : 8.6;
        return (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y + 1.1} r={r} fill="rgba(255,255,255,0.55)" />
            <circle cx={x} cy={y} r={r} fill={`url(#${pipId})`} />
            <circle
              cx={x}
              cy={y}
              r={r - 0.8}
              fill="none"
              stroke="rgba(0,0,0,0.16)"
              strokeWidth="1.2"
            />
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Tier 0 (MD-0010): no WebGL. Flat dice faces animated with GSAP, or, under reduced motion,
 * no motion at all: the faces simply appear with a 150 ms crossfade.
 */
export default function Dice2D({
  controller,
  restFaces,
  reduced,
}: {
  controller: ThrowController;
  restFaces: [Face, Face];
  reduced: boolean;
}) {
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
  );
  const box = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<[Face, Face]>(restFaces);
  const throwing = state?.status === "throwing";

  useEffect(() => {
    const tick = () => controller.tick(performance.now());
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, [controller]);

  // While waiting: flicker random faces and wobble. Never under reduced motion.
  useEffect(() => {
    const el = box.current;
    if (!throwing || reduced || !el) return;
    const tl = gsap.timeline({ repeat: -1 });
    tl.to(el.children, {
      y: -18,
      rotation: (i) => (i ? -24 : 24),
      duration: 0.16,
      ease: "power2.out",
    }).to(el.children, {
      y: 0,
      rotation: 0,
      duration: 0.16,
      ease: "power2.in",
    });
    const flicker = setInterval(
      () =>
        setShown([
          (1 + Math.floor(Math.random() * 6)) as Face,
          (1 + Math.floor(Math.random() * 6)) as Face,
        ]),
      110,
    );
    return () => {
      tl.kill();
      clearInterval(flicker);
      gsap.set(el.children, { y: 0, rotation: 0 });
    };
  }, [throwing, reduced]);

  // On the result, show the server's faces.
  const faces = state?.th.faces;
  const resultAt = state?.th.resultAt;
  useEffect(() => {
    if (!faces || resultAt == null) return;
    const wait = reduced ? 0 : Math.max(0, MIN_DWELL - resultAt);
    const id = setTimeout(() => {
      setShown(faces);
      if (box.current)
        gsap.fromTo(
          box.current,
          { opacity: reduced ? 0 : 1, scale: reduced ? 1 : 1.12 },
          {
            opacity: 1,
            scale: 1,
            duration: reduced ? 0.15 : 0.3,
            ease: "back.out(2)",
          },
        );
    }, wait);
    return () => clearTimeout(id);
  }, [faces, resultAt, reduced]);

  return (
    <div className="grid h-full place-items-center">
      <div ref={box} className="flex gap-5">
        {reduced && throwing && !faces ? (
          <span className="text-v1-dim text-4xl font-bold tracking-widest">
            …
          </span>
        ) : (
          shown.map((f, i) => <DieFace key={i} value={f} size={84} />)
        )}
      </div>
    </div>
  );
}
