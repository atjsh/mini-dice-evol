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
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden
      className="drop-shadow-[0_2px_4px_rgba(15,23,42,0.18)]"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f2f4f8" />
        </linearGradient>
      </defs>
      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="22"
        fill={`url(#${gradId})`}
        stroke="#0f172a"
        strokeOpacity="0.1"
        strokeWidth="2"
      />
      {PIPS[value].map(([x, y]) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r={value === 1 ? 12 : 8.5}
          fill={value === 1 ? "#ff3b30" : "#1d1d1f"}
        />
      ))}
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
