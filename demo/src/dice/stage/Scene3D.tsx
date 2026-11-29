import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import {
  BackSide,
  BoxGeometry,
  BufferAttribute,
  CircleGeometry,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshBasicMaterial,
  MeshMatcapMaterial,
  Object3D,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  RingGeometry,
  Vector2,
  Vector3,
  type Camera,
  type CanvasTexture,
  type Group,
  type Mesh,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import type { ThrowController } from "../controller.ts";
import {
  DEFAULT_BOUNDS,
  REST,
  REST_YAW,
  TRAY_RADIUS,
  type DiceEffect,
  type PlayBounds,
} from "../effect.ts";
import { EFFECTS } from "../effects/index.ts";
import { FACE_NORMAL, orientationFor, type Face } from "../faces.ts";
import {
  axisAngle,
  fromEulerDeg,
  mul,
  rotate,
  type Quat,
  type Vec3,
} from "../math.ts";
import type { Pose } from "../physics/plan.ts";
import { rng } from "../random.ts";
import {
  burstsBetween,
  clampHeld,
  cuesBetween,
  sample,
  type Frame,
  type Throw,
} from "../sampler.ts";
import { TIERS, type Tier } from "../tier.ts";
import { HOLD_Y, OVERLAY_HOLD_Y, type HoldState } from "./hold.ts";
import { blobShadow } from "./shadow.ts";
import {
  dieAtlas,
  dieNormal,
  feltTex,
  matcap,
  runeRing,
  shadowTex,
} from "./textures.ts";

/** Dealer felt inside the tray mode stage (used by #/frames). */
export const FELT = "#1f4a3a";

export interface StageStats {
  fps: number;
  draws: number;
}

export interface ShrinkAnim {
  active: boolean;
  startedAt: number;
  durationMs: number;
  from: [Pose, Pose];
  faces: [Face, Face];
  /** Live getter returning the two mini DieFace slot rects inside the player's roll bubble. */
  getTargets: () => [DOMRect, DOMRect] | null;
  /** Called right as the 3D dice reach the bubble slots so the 2D icons cross-fade in seamlessly. */
  onReveal?: () => void;
  revealed?: boolean;
  onComplete: () => void;
}

export type ClientProjector = (
  clientX: number,
  clientY: number,
  planeY?: number,
) => Vec3 | null;

interface Props {
  controller: ThrowController;
  tier: Exclude<Tier, 0>;
  restFaces: [Face, Face];
  /** Where the dice lie (after a physical throw), drawn while no throw plays. */
  rest?: [Pose, Pose] | null;
  onCue: (name: string, level: number) => void;
  onStats?: (s: StageStats) => void;
  /** Freeze the throw at this many ms after the gesture (golden frames, screenshots). */
  frozenAt?: number;
  /** Grab & Drop: the pointer while the player holds the dice. */
  hold?: RefObject<HoldState>;
  /** "overlay": transparent full-chat-pane layer with overhead camera; "tray": circular felt tray. */
  mode?: "overlay" | "tray";
  /** Updated with the live viewport rectangular bounds in "overlay" mode. */
  boundsRef?: RefObject<PlayBounds>;
  /** Reserved height (px) at the bottom for the sticky dock in "overlay" mode. */
  dockInsetPx?: number;
  /** Reserved height (px) at the top for the mobile header in "overlay" mode. */
  topInsetPx?: number;
  /** Mutable ref receiving a client-px → world-plane projector in "overlay" mode. */
  projectorRef?: RefObject<ClientProjector | null>;
  /** Driven outside React to shrink landed dice into the player's roll chat bubble. */
  shrinkTargetRef?: RefObject<ShrinkAnim | null>;
  /** In "overlay" mode, whether idle dice should remain visible (false once shrunk into bubble). */
  visibleIdle?: boolean;
  /** Whether the surrounding UI is in dark mode (drives studio matcap & shadow opacity). */
  isDark?: boolean;
}

/** Remaps a box's six face groups into the 3×2 atlas and merges them into one group. */
function atlasBox(): RoundedBoxGeometry {
  const geo = new RoundedBoxGeometry(1, 1, 1, 5, 0.14);
  const uv = geo.getAttribute("uv") as BufferAttribute;
  const index = geo.getIndex();
  geo.groups.forEach((group, cell) => {
    const col = cell % 3;
    const row = Math.floor(cell / 3);
    const seen = new Set<number>();
    for (let i = group.start; i < group.start + group.count; i++) {
      const v = index ? index.getX(i) : i;
      if (seen.has(v)) continue;
      seen.add(v);
      uv.setXY(v, (col + uv.getX(v)) / 3, uv.getY(v) / 2 + (1 - row) / 2);
    }
  });
  geo.clearGroups();
  uv.needsUpdate = true;
  return geo;
}

const tmp = new Object3D();
const up = new Vector3(0, 1, 0);
const q3 = new Quaternion();
const qFrom = new Quaternion();
const qTo = new Quaternion();
const hidden = new Matrix4().makeScale(0, 0, 0);
const toThree = (q: Quat) => q3.set(q[0], q[1], q[2], q[3]);

function bowl(): LatheGeometry {
  return new LatheGeometry(
    [
      [0, 0],
      [0.4, 0.03],
      [0.68, 0.1],
      [0.86, 0.22],
      [0.96, 0.36],
      [1, 0.5],
      [1.06, 0.55],
      [1.11, 0.52],
    ].map(([r, y]) => new Vector2(r, y)),
    28,
  );
}

function shadowPlane() {
  const g = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.setAttribute("alpha", new InstancedBufferAttribute(new Float32Array(2), 1));
  return g;
}

function shadowMaterial() {
  const m = new MeshBasicMaterial({
    map: shadowTex(),
    transparent: true,
    depthWrite: false,
  });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float alpha;\nvarying float vAlpha;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvAlpha = alpha;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vAlpha;")
      .replace(
        "vec4 diffuseColor = vec4( diffuse, opacity );",
        "vec4 diffuseColor = vec4( diffuse, opacity * vAlpha );",
      );
  };
  return m;
}

function spoonOutside() {
  const parts = [
    new BoxGeometry(0.6, 0.16, 0.3).translate(0, -0.02, 0),
    new BoxGeometry(0.26, 0.08, 0.6).translate(0, 0.02, 0.4),
    bowl().scale(1.6, 1, 1).translate(0, -0.06, 1.55),
  ].map((g) => g.toNonIndexed());
  const merged = mergeGeometries(parts)!;
  for (const g of parts) g.dispose();
  return merged;
}

function dieMaterial(mc: CanvasTexture) {
  const m = new MeshMatcapMaterial({
    matcap: mc,
    map: dieAtlas(),
    normalMap: dieNormal(),
    normalScale: new Vector2(0.7, 0.7),
    transparent: true,
  });
  m.customProgramCacheKey = () => "die-matcap-horizon";
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;",
      `#ifdef USE_MATCAP
        vec2 geoUv = vec2( dot( x, nonPerturbedNormal ), dot( y, nonPerturbedNormal ) ) * 0.495 + 0.5;
        vec3 geoMatcap = texture2D( matcap, geoUv ).rgb;
        float lit = smoothstep( 0.45, 0.82, dot( geoMatcap, vec3( 0.2126, 0.7152, 0.0722 ) ) );
        matcapColor.rgb = min( matcapColor.rgb, mix( geoMatcap, max( matcapColor.rgb, geoMatcap ), lit ) );
      #endif
      vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;`,
    );
  };
  return m;
}

function makeAssets() {
  const matcapDark = matcap("dark");
  const matcapLight = matcap("light");
  return {
    matcapDark,
    matcapLight,
    dieGeo: atlasBox(),
    dieMat: dieMaterial(matcapDark),
    shadowGeo: shadowPlane(),
    shadowMat: shadowMaterial(),
    feltGeo: new CircleGeometry(TRAY_RADIUS, 72).rotateX(-Math.PI / 2),
    feltMat: new MeshBasicMaterial({ map: feltTex(FELT) }),
    rimGeo: new LatheGeometry(
      [
        [TRAY_RADIUS, 0],
        [TRAY_RADIUS, 0.4],
        [TRAY_RADIUS + 0.04, 0.5],
        [TRAY_RADIUS + 0.13, 0.55],
        [TRAY_RADIUS + 0.24, 0.52],
        [TRAY_RADIUS + 0.31, 0.42],
        [TRAY_RADIUS + 0.32, 0],
      ].map(([r, y]) => new Vector2(r, y)),
      96,
    ),
    rimMat: new MeshMatcapMaterial({
      matcap: matcapDark,
      color: "#6b452b",
      side: DoubleSide,
    }),
    cupGeo: new LatheGeometry(
      [
        [0, 1.92],
        [1.47, 1.92],
        [1.74, 0.02],
        [1.76, 0],
        [1.9, 0],
        [1.93, 0.05],
        [1.9, 0.15],
        [1.84, 0.17],
        [1.57, 2],
        [0, 2],
      ].map(([r, y]) => new Vector2(r, y)),
      40,
    ),
    cupMat: new MeshMatcapMaterial({
      matcap: matcapDark,
      color: "#ff6b5e",
      transparent: true,
      side: DoubleSide,
    }),
    spoonGeo: spoonOutside(),
    spoonInGeo: bowl().scale(1.6, 1, 1).translate(0, -0.06, 1.55),
    woodMat: new MeshMatcapMaterial({ matcap: matcapDark, color: "#c58444" }),
    woodInMat: new MeshMatcapMaterial({
      matcap: matcapDark,
      color: "#8d5326",
      side: BackSide,
    }),
    runeGeo: new RingGeometry(0.05, 1, 64),
    runeMat: new MeshBasicMaterial({
      map: runeRing(),
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
    }),
    sparkGeo: new PlaneGeometry(0.11, 0.11).rotateX(-0.87),
    sparkMat: new MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      depthWrite: false,
    }),
  };
}

type Assets = ReturnType<typeof makeAssets>;

function syncThemeMaterials(assets: Assets, isDark: boolean) {
  assets.dieMat.matcap = isDark ? assets.matcapDark : assets.matcapLight;
  assets.shadowMat.opacity = isDark ? 0.85 : 0.48;
}

const OVERLAY_FOV = 42;
const EMERGE_MS = 135;

function easeOutBack(x: number): number {
  const c1 = 1.4;
  const c3 = c1 + 1;
  return 1 + c3 * (x - 1) ** 3 + c1 * (x - 1) ** 2;
}

function easeInOutQuart(x: number): number {
  return x < 0.5 ? 8 * x * x * x * x : 1 - (-2 * x + 2) ** 4 / 2;
}

function smoothstep01(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Quarter turns whose 3D pip layout matches Dice2D.tsx's SVG pips for each face. */
const VALID_2D_YAWS: Record<Face, readonly number[]> = {
  1: [0, 1, 2, 3],
  2: [0, 2],
  3: [1, 3],
  4: [0, 1, 2, 3],
  5: [0, 1, 2, 3],
  6: [0, 2],
};

/** Camera-plane tilt matching the overlay camera's (0, H, 0.14·H) look angle so the top face turns square to the screen. */
const CAMERA_PLANE_TILT = axisAngle([1, 0, 0], Math.atan2(0.14, 1));
const qCand = new Quaternion();

function best2DTargetQuat(
  fromQ: Quaternion,
  face: Face,
  out: Quaternion,
): Quaternion {
  let bestDot = -1;
  for (const k of VALID_2D_YAWS[face]) {
    const q = mul(CAMERA_PLANE_TILT, orientationFor(face, k));
    qCand.set(q[0], q[1], q[2], q[3]);
    const d = Math.abs(fromQ.dot(qCand));
    if (d > bestDot) {
      bestDot = d;
      out.copy(qCand);
    }
  }
  return out;
}

interface DriverArgs {
  assets: Assets;
  refs: {
    dice: RefObject<InstancedMesh | null>;
    shadows: RefObject<InstancedMesh | null>;
    sparks: RefObject<InstancedMesh | null>;
    cup: RefObject<Mesh | null>;
    spoon: RefObject<Group | null>;
    rune: RefObject<Group | null>;
  };
  controller: ThrowController;
  draw: () => void;
  camera: Camera;
  domElement: HTMLCanvasElement;
  onCue: (name: string, level: number) => void;
  restFaces: [Face, Face];
  rest?: [Pose, Pose] | null;
  cap: number;
  frozenAt?: number;
  hold?: RefObject<HoldState>;
  mode: "overlay" | "tray";
  boundsRef?: RefObject<PlayBounds>;
  shrinkTargetRef?: RefObject<ShrinkAnim | null>;
  visibleIdle: boolean;
  diePxRef: RefObject<number>;
}

function runDriver({
  assets,
  refs,
  controller,
  draw,
  camera,
  domElement,
  onCue,
  restFaces,
  rest,
  cap,
  frozenAt,
  hold,
  mode,
  boundsRef,
  shrinkTargetRef,
  visibleIdle,
  diePxRef,
}: DriverArgs): () => void {
  const particles: Particle[] = [];
  let lastT = 0;
  let lastId = -1;
  let settled = false;
  const ended = controller.state;
  if (ended && ended.status !== "throwing") {
    lastId = ended.id;
    settled = true;
  }
  let returning: number | null = null;
  let clearedIdle = false;

  const ray = new Raycaster();
  const ndc = new Vector2();
  const holdPlane = new Plane(
    new Vector3(0, 1, 0),
    -(mode === "overlay" ? OVERLAY_HOLD_Y : HOLD_Y),
  );
  const floorPlane = new Plane(new Vector3(0, 1, 0), -0.5);
  const hit = new Vector3();

  const projectClientToFloor = (cx: number, cy: number): Vec3 | null => {
    const r = domElement.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    ndc.set(
      ((cx - r.left) / r.width) * 2 - 1,
      -((cy - r.top) / r.height) * 2 + 1,
    );
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(floorPlane, hit) ? [hit.x, 0.5, hit.z] : null;
  };

  const hideAll = () => {
    const d = refs.dice.current;
    const s = refs.shadows.current;
    if (!d || !s) return;
    const alpha = assets.shadowGeo.getAttribute(
      "alpha",
    ) as InstancedBufferAttribute;
    for (const i of [0, 1] as const) {
      d.setMatrixAt(i, hidden);
      s.setMatrixAt(i, hidden);
      alpha.setX(i, 0);
    }
    d.instanceMatrix.needsUpdate = true;
    s.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;
    if (refs.cup.current) refs.cup.current.visible = false;
    if (refs.spoon.current) refs.spoon.current.visible = false;
    if (refs.rune.current) refs.rune.current.visible = false;
  };

  const apply = (
    f: Frame | null,
    effect: DiceEffect | null = null,
    fade = 1,
    scaleMul = 1,
  ) => {
    const d = refs.dice.current;
    const s = refs.shadows.current;
    if (!d || !s) return;
    const bounds = mode === "overlay" ? boundsRef?.current : DEFAULT_BOUNDS;
    const alpha = assets.shadowGeo.getAttribute(
      "alpha",
    ) as InstancedBufferAttribute;
    let opacity = 1;
    for (const i of [0, 1] as const) {
      const node = f ? f.nodes[i ? "die1" : "die0"] : null;
      const pos = node?.position ?? rest?.[i]?.p ?? REST[i];
      const rot = f
        ? f.dice[i]
        : (rest?.[i]?.q ??
          mul(fromEulerDeg([0, REST_YAW[i], 0]), orientationFor(restFaces[i])));
      const op = (node?.opacity ?? 1) * fade;
      const sc = (node?.scale ?? 1) * scaleMul;
      if (op < 0.02 || sc < 0.02) {
        d.setMatrixAt(i, hidden);
      } else {
        tmp.position.set(pos[0], pos[1], pos[2]);
        tmp.quaternion.copy(toThree(rot));
        tmp.scale.setScalar(sc);
        tmp.updateMatrix();
        d.setMatrixAt(i, tmp.matrix);
        opacity = Math.min(opacity, op);
      }
      const sn = f?.nodes[i ? "shadow1" : "shadow0"];
      if (sn?.animated) {
        tmp.position.set(sn.position[0], 0.012, sn.position[2]);
        tmp.scale.setScalar(1.3 * sn.scale * scaleMul);
        alpha.setX(i, sn.opacity * fade);
      } else {
        const b = blobShadow(pos, op, sc, bounds);
        tmp.position.set(b.x, 0.012, b.z);
        tmp.scale.setScalar(b.alpha > 0.002 ? b.size : 0);
        alpha.setX(i, b.alpha);
      }
      const ax = [rotate(rot, [1, 0, 0]), rotate(rot, [0, 0, 1])];
      const a = Math.abs(ax[0]![1]) < Math.abs(ax[1]![1]) ? ax[0]! : ax[1]!;
      tmp.quaternion.setFromAxisAngle(up, Math.atan2(-a[2], a[0]));
      tmp.updateMatrix();
      s.setMatrixAt(i, tmp.matrix);
    }
    assets.dieMat.opacity = opacity;
    d.instanceMatrix.needsUpdate = true;
    s.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;

    const placeProp = (
      obj: Object3D | null,
      name: "cup" | "spoon" | "rune",
      mat?: { opacity: number },
    ) => {
      if (!obj) return;
      const on = mode === "tray" && Boolean(effect?.props.includes(name));
      const n = f?.nodes[name];
      obj.visible =
        on && Boolean(n) && (n?.opacity ?? 1) > 0.01 && (n?.scale ?? 1) > 0.01;
      if (!obj.visible || !n) return;
      obj.position.set(n.position[0], n.position[1], n.position[2]);
      obj.quaternion.copy(toThree(n.rotation));
      obj.scale.setScalar(n.scale);
      if (mat) mat.opacity = n.opacity;
    };
    placeProp(refs.cup.current, "cup", assets.cupMat);
    placeProp(refs.spoon.current, "spoon");
    placeProp(refs.rune.current, "rune", assets.runeMat);
  };

  let wasHeld = false;

  const holdFrame = (h: HoldState, now: number) => {
    const holdY = mode === "overlay" ? OVERLAY_HOLD_Y : HOLD_Y;
    const bounds = mode === "overlay" ? boundsRef?.current : undefined;
    const base = ([0, 1] as const).map((i) => ({
      p: h.emergeFrom?.[i] ?? rest?.[i]?.p ?? REST[i],
      q:
        rest?.[i]?.q ??
        mul(fromEulerDeg([0, REST_YAW[i], 0]), orientationFor(restFaces[i])),
    }));
    const dx = base[1]!.p[0] - base[0]!.p[0];
    const dz = base[1]!.p[2] - base[0]!.p[2];
    const dl = Math.hypot(dx, dz);
    const dir: Vec3 = dl > 1e-6 ? [dx / dl, 0, dz / dl] : [1, 0, 0];
    if (h.last === 0 || !h.at) {
      h.at = [[...base[0]!.p], [...base[1]!.p]] as [Vec3, Vec3];
      h.vel = [
        [0, 0, 0],
        [0, 0, 0],
      ];
      h.last = now;
    }
    ndc.set(h.ndc[0], h.ndc[1]);
    ray.setFromCamera(ndc, camera);
    const raw: Vec3 = ray.ray.intersectPlane(holdPlane, hit)
      ? [hit.x, holdY, hit.z]
      : [0, holdY, 0];
    let c: Vec3;
    if (mode === "overlay" && bounds?.kind === "rect") {
      c = clampHeld(raw, bounds);
    } else {
      const rh = Math.hypot(raw[0], raw[2]);
      c = clampHeld(
        rh > 1.4 ? [(raw[0] * 1.4) / rh, holdY, (raw[2] * 1.4) / rh] : raw,
      );
    }
    const dt = Math.min(0.05, Math.max(0, (now - h.last) / 1000));
    h.last = now;
    const w = 16;
    const zeta = 0.85;
    const steps = Math.max(1, Math.ceil(dt / 0.004));
    for (const i of [0, 1] as const) {
      const sway = Math.sin(now / (170 + i * 37) + i) * 0.06;
      const target: Vec3 = [
        c[0] + dir[0] * (i ? 0.78 : -0.78),
        c[1] + sway,
        c[2] + dir[2] * (i ? 0.78 : -0.78),
      ];
      const p = h.at[i];
      const v = h.vel[i];
      for (let k = 0; k < steps; k++) {
        const d = dt / steps;
        for (const a of [0, 1, 2] as const) {
          v[a] += (w * w * (target[a] - p[a]) - 2 * zeta * w * v[a]) * d;
          p[a] += v[a] * d;
        }
      }
    }
    const rot = [0, 1].map((i) => {
      const v = h.vel[i]!;
      const sp = Math.hypot(v[0], v[2]);
      if (sp < 1e-3) return base[i]!.q;
      const lean = Math.min(0.45, sp * 0.06);
      return mul(axisAngle([v[2] / sp, 0, -v[0] / sp], lean), base[i]!.q);
    }) as [Quat, Quat];
    h.rot = rot;
    const held: Throw = {
      seed: 1,
      energy: 1,
      resultAt: null,
      faces: null,
      failedAt: null,
      from: restFaces,
      rest: rest ?? undefined,
      releasedAt: null,
      grab: { at: h.at, vel: h.vel, rot },
      bounds,
    };
    const emergeU =
      mode === "overlay" && h.startedAt > 0
        ? Math.min(1, Math.max(0, (now - h.startedAt) / EMERGE_MS))
        : 1;
    const scaleMul = emergeU < 1 ? 0.35 + 0.65 * easeOutBack(emergeU) : 1;
    apply(sample(EFFECTS.grabDrop, held, 0), EFFECTS.grabDrop, 1, scaleMul);
  };

  const shrinkFrame = (anim: ShrinkAnim, now: number): boolean => {
    const d = refs.dice.current;
    const s = refs.shadows.current;
    if (!d || !s) return false;
    const targets = anim.getTargets();
    if (!targets) {
      anim.active = false;
      hideAll();
      anim.onComplete();
      return true;
    }
    const u = Math.min(
      1,
      Math.max(0, (now - anim.startedAt) / anim.durationMs),
    );
    const e = easeInOutQuart(u);
    const alpha = assets.shadowGeo.getAttribute(
      "alpha",
    ) as InstancedBufferAttribute;
    const bounds = boundsRef?.current;
    const diePx = Math.max(36, diePxRef.current);
    if (u >= 0.7 && !anim.revealed) {
      anim.revealed = true;
      anim.onReveal?.();
    }
    const fadeOut = u > 0.74 ? Math.max(0, 1 - (u - 0.74) / 0.26) : 1;
    const flat = 1 - 0.72 * smoothstep01(0.55, 1, u);
    const shadowFade = Math.max(0, 1 - u / 0.65) ** 2;

    for (const i of [0, 1] as const) {
      const rect = targets[i];
      const to = projectClientToFloor(
        rect.left + rect.width / 2,
        rect.top + rect.height / 2,
      );
      if (!to) {
        anim.active = false;
        hideAll();
        anim.onComplete();
        return true;
      }
      const from = anim.from[i];
      const arcY = Math.sin(Math.PI * u) * 0.42;
      const px = from.p[0] + (to[0] - from.p[0]) * e;
      const py = from.p[1] + (to[1] - from.p[1]) * e + arcY;
      const pz = from.p[2] + (to[2] - from.p[2]) * e;

      const targetScale = Math.max(0.24, Math.min(0.65, rect.width / diePx));
      const sc = 1 + (targetScale - 1) * e;

      qFrom.set(from.q[0], from.q[1], from.q[2], from.q[3]);
      best2DTargetQuat(qFrom, anim.faces[i], qTo);
      qFrom.slerp(qTo, e);

      const fn = FACE_NORMAL[anim.faces[i]];
      tmp.position.set(px, py, pz);
      tmp.quaternion.copy(qFrom);
      tmp.scale.set(
        fn[0] !== 0 ? sc * flat : sc,
        fn[1] !== 0 ? sc * flat : sc,
        fn[2] !== 0 ? sc * flat : sc,
      );
      tmp.updateMatrix();
      d.setMatrixAt(i, tmp.matrix);

      const b = blobShadow([px, py, pz], shadowFade, sc, bounds);
      tmp.position.set(b.x, 0.012, b.z);
      tmp.scale.setScalar(b.alpha > 0.002 ? b.size : 0);
      tmp.quaternion.identity();
      tmp.updateMatrix();
      s.setMatrixAt(i, tmp.matrix);
      alpha.setX(i, b.alpha);
    }
    assets.dieMat.opacity = fadeOut;
    d.instanceMatrix.needsUpdate = true;
    s.instanceMatrix.needsUpdate = true;
    alpha.needsUpdate = true;

    if (u >= 1) {
      anim.active = false;
      hideAll();
      anim.onComplete();
    }
    return true;
  };

  const tick = () => {
    const c = controller.state;
    const now =
      frozenAt !== undefined && c ? c.startedAt + frozenAt : performance.now();
    let render = false;
    const h = hold?.current;
    const shrink = shrinkTargetRef?.current;
    const throwing = c?.status === "throwing";
    const holding = Boolean(h?.active);
    const shrinking = Boolean(shrink?.active);

    if (holding) {
      clearedIdle = false;
      holdFrame(h!, now);
      wasHeld = true;
      render = true;
    } else if (wasHeld && !throwing) {
      wasHeld = false;
      if (mode === "overlay" && !visibleIdle) hideAll();
      else apply(null);
      render = true;
    } else if (throwing) {
      wasHeld = false;
      clearedIdle = false;
    }

    if (c && c.id !== lastId) {
      lastId = c.id;
      lastT = 0;
      settled = false;
    }

    if (c && !settled && !holding) {
      const t = now - c.startedAt;
      const effect = EFFECTS[c.effect];
      for (const cue of cuesBetween(effect, c.th, lastT, t))
        onCue(cue.name, cue.level);
      for (const b of burstsBetween(effect, c.th, lastT, t)) {
        const r = rng(c.th.seed + Math.round(b.atMs));
        for (let k = 0; k < Math.min(b.count, cap); k++) {
          const a = r() * Math.PI * 2;
          const sp = 1.2 + r() * 2.2;
          particles.push({
            born: now,
            origin: new Vector3(...b.at3),
            vel: new Vector3(Math.cos(a) * sp, 2 + r() * 3, Math.sin(a) * sp),
          });
        }
        assets.sparkMat.color.set(b.color);
      }
      lastT = t;
      const emergeU =
        mode === "overlay" && c.effect !== "grabDrop"
          ? Math.min(1, Math.max(0, t / EMERGE_MS))
          : 1;
      const scaleMul = emergeU < 1 ? 0.35 + 0.65 * easeOutBack(emergeU) : 1;
      apply(sample(effect, c.th, t), effect, 1, scaleMul);
      if (frozenAt === undefined) controller.tick(now);
      settled =
        frozenAt !== undefined || controller.state?.status !== "throwing";
      if (frozenAt === undefined && controller.state?.status === "failed")
        returning = mode === "overlay" ? null : now;
      render = true;
    } else if (shrinking && shrink) {
      clearedIdle = false;
      if (shrinkFrame(shrink, now)) render = true;
    } else if (returning !== null) {
      const k = Math.min(1, (now - returning) / 350);
      apply(null, null, k);
      if (k >= 1) returning = null;
      render = true;
    } else if (
      mode === "overlay" &&
      !visibleIdle &&
      !throwing &&
      !holding &&
      !shrinking &&
      !clearedIdle
    ) {
      hideAll();
      clearedIdle = true;
      render = true;
    }

    const sp = refs.sparks.current;
    if (sp && particles.length) {
      for (let k = particles.length - 1; k >= 0; k--)
        if (now - particles[k]!.born > 700) particles.splice(k, 1);
      for (let k = 0; k < cap; k++) {
        const p = particles[k];
        if (!p) {
          sp.setMatrixAt(k, hidden);
          continue;
        }
        const age = (now - p.born) / 1000;
        tmp.position.copy(p.origin).addScaledVector(p.vel, age);
        tmp.position.y -= 4.9 * age * age;
        tmp.quaternion.identity();
        tmp.scale.setScalar(1 - age / 0.7);
        tmp.updateMatrix();
        sp.setMatrixAt(k, tmp.matrix);
      }
      sp.instanceMatrix.needsUpdate = true;
      render = true;
    } else if (sp && sp.count) {
      for (let k = 0; k < cap; k++) sp.setMatrixAt(k, hidden);
      sp.instanceMatrix.needsUpdate = true;
    }
    if (render) draw();
  };

  if (mode === "overlay" && !visibleIdle && !controller.busy) {
    hideAll();
    clearedIdle = true;
  } else {
    apply(null);
  }
  draw();
  let frames = 0;
  let raf = requestAnimationFrame(function warm() {
    if (!controller.state) {
      if (mode === "overlay" && !visibleIdle) hideAll();
      else apply(null);
    }
    draw();
    if (++frames < 3) raf = requestAnimationFrame(warm);
  });
  let loop = requestAnimationFrame(function frame() {
    tick();
    loop = requestAnimationFrame(frame);
  });
  return () => {
    cancelAnimationFrame(raf);
    cancelAnimationFrame(loop);
  };
}

function syncOverlayCamera(
  camera: Camera,
  size: { width: number; height: number },
  dockInsetPx: number,
  topInsetPx: number,
  domElement: HTMLCanvasElement,
  boundsRef: RefObject<PlayBounds> | undefined,
  projectorRef: RefObject<ClientProjector | null> | undefined,
  diePxRef: RefObject<number>,
) {
  if (!(camera instanceof PerspectiveCamera)) return;
  if (size.width <= 0 || size.height <= 0) return;

  const targetPx = Math.max(
    52,
    Math.min(68, Math.min(size.width, size.height) * 0.115),
  );
  diePxRef.current = targetPx;

  const halfTan = Math.tan((OVERLAY_FOV * Math.PI) / 360);
  const H = 0.5 + size.height / (2 * targetPx * halfTan);
  camera.position.set(0, H, H * 0.14);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();

  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const out = new Vector3();
  const hitAt = (nx: number, ny: number): Vector3 | null => {
    ray.setFromCamera(new Vector2(nx, ny), camera);
    return ray.ray.intersectPlane(ground, out) ? out.clone() : null;
  };

  const padX = Math.max(20, targetPx * 0.35);
  const leftNdc = (padX / size.width) * 2 - 1;
  const rightNdc = ((size.width - padX) / size.width) * 2 - 1;
  const topNdc = 1 - ((topInsetPx + 14) / size.height) * 2;
  const bottomNdc = 1 - ((size.height - dockInsetPx - 10) / size.height) * 2;

  const tl = hitAt(leftNdc, topNdc);
  const tr = hitAt(rightNdc, topNdc);
  const bl = hitAt(leftNdc, bottomNdc);
  const br = hitAt(rightNdc, bottomNdc);
  const screenBot = hitAt(0, -1);

  if (tl && tr && bl && br && boundsRef) {
    const minX = Math.max(tl.x, bl.x);
    const maxX = Math.min(tr.x, br.x);
    const minZ = Math.max(tl.z, tr.z);
    const maxZ = Math.min(bl.z, br.z);
    if (maxX - minX > 2.2 && maxZ - minZ > 2.2) {
      boundsRef.current = {
        kind: "rect",
        minX,
        maxX,
        minZ,
        maxZ,
        exitZ: screenBot ? screenBot.z + 1.4 : maxZ + 3.6,
      };
    }
  }

  if (projectorRef) {
    const plane = new Plane(new Vector3(0, 1, 0), -0.5);
    const pOut = new Vector3();
    const pRay = new Raycaster();
    const pNdc = new Vector2();
    projectorRef.current = (clientX, clientY, planeY = 0.5) => {
      const rect = domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pNdc.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1,
      );
      plane.constant = -planeY;
      pRay.setFromCamera(pNdc, camera);
      return pRay.ray.intersectPlane(plane, pOut)
        ? [pOut.x, planeY, pOut.z]
        : null;
    };
  }
}

interface Particle {
  born: number;
  origin: Vector3;
  vel: Vector3;
}

function Stage({
  controller,
  tier,
  restFaces,
  rest,
  onCue,
  onStats,
  frozenAt,
  hold,
  mode = "tray",
  boundsRef,
  dockInsetPx = 156,
  topInsetPx = 16,
  projectorRef,
  shrinkTargetRef,
  visibleIdle = true,
  isDark = true,
}: Props) {
  const spec = TIERS[tier];
  const advance = useThree((s) => s.advance);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const dice = useRef<InstancedMesh>(null);
  const shadows = useRef<InstancedMesh>(null);
  const sparks = useRef<InstancedMesh>(null);
  const cup = useRef<Mesh>(null);
  const spoon = useRef<Group>(null);
  const rune = useRef<Group>(null);
  const diePxRef = useRef(60);

  const assets = useMemo(() => makeAssets(), []);

  useEffect(
    () => () => Object.values(assets).forEach((a) => a.dispose()),
    [assets],
  );

  useEffect(() => {
    syncThemeMaterials(assets, isDark);
    advance(performance.now());
  }, [assets, isDark, advance]);

  // Revised near-overhead perspective camera + dynamic viewport-rect physics bounds in overlay mode.
  useEffect(() => {
    if (mode !== "overlay") return;
    syncOverlayCamera(
      camera,
      size,
      dockInsetPx,
      topInsetPx,
      gl.domElement,
      boundsRef,
      projectorRef,
      diePxRef,
    );
    advance(performance.now());
  }, [
    mode,
    camera,
    size,
    dockInsetPx,
    topInsetPx,
    boundsRef,
    projectorRef,
    gl.domElement,
    advance,
  ]);

  useEffect(
    () =>
      runDriver({
        assets,
        refs: { dice, shadows, sparks, cup, spoon, rune },
        controller,
        draw: () => advance(performance.now()),
        camera,
        domElement: gl.domElement,
        onCue,
        restFaces,
        rest,
        cap: spec.particles,
        frozenAt,
        hold,
        mode,
        boundsRef,
        shrinkTargetRef,
        visibleIdle,
        diePxRef,
      }),
    [
      assets,
      controller,
      advance,
      camera,
      gl.domElement,
      onCue,
      restFaces,
      rest,
      spec.particles,
      frozenAt,
      hold,
      mode,
      boundsRef,
      shrinkTargetRef,
      visibleIdle,
    ],
  );

  return (
    <>
      {mode === "tray" ? (
        <>
          <color attach="background" args={["#000000"]} />
          <mesh geometry={assets.feltGeo} material={assets.feltMat} />
          <mesh geometry={assets.rimGeo} material={assets.rimMat} />
        </>
      ) : null}
      <instancedMesh
        ref={shadows}
        args={[assets.shadowGeo, assets.shadowMat, 2]}
        frustumCulled={false}
        renderOrder={1}
      />
      <instancedMesh
        ref={dice}
        args={[assets.dieGeo, assets.dieMat, 2]}
        frustumCulled={false}
        renderOrder={2}
      />
      <instancedMesh
        ref={sparks}
        args={[assets.sparkGeo, assets.sparkMat, spec.particles]}
        frustumCulled={false}
        renderOrder={3}
      />
      {mode === "tray" ? (
        <>
          <mesh
            ref={cup}
            geometry={assets.cupGeo}
            material={assets.cupMat}
            visible={false}
            renderOrder={4}
          />
          <group ref={spoon} visible={false}>
            <mesh geometry={assets.spoonGeo} material={assets.woodMat} />
            <mesh geometry={assets.spoonInGeo} material={assets.woodInMat} />
          </group>
          <group ref={rune} visible={false}>
            <mesh
              geometry={assets.runeGeo}
              material={assets.runeMat}
              rotation-x={-Math.PI / 2}
            />
          </group>
        </>
      ) : null}
      {onStats ? <Stats onStats={onStats} /> : null}
    </>
  );
}

function Stats({ onStats }: { onStats: (s: StageStats) => void }) {
  const acc = useRef({ frames: 0, since: 0 });
  useFrame((state) => {
    const a = acc.current;
    a.frames++;
    const now = performance.now();
    if (a.since === 0) a.since = now;
    if (now - a.since > 500) {
      if (a.frames > 2)
        onStats({
          fps: Math.round((a.frames * 1000) / (now - a.since)),
          draws: state.gl.info.render.calls,
        });
      a.frames = 0;
      a.since = now;
    }
  });
  return null;
}

/** The 3D dice stage. One canvas, rendered by the driver only while something moves (`frameloop="never"`). */
export default function Scene3D(props: Props) {
  const spec = TIERS[props.tier];
  const overlay = props.mode === "overlay";
  return (
    <Canvas
      frameloop="never"
      dpr={[1, spec.dprCap]}
      gl={{
        antialias: spec.antialias,
        alpha: overlay,
        premultipliedAlpha: overlay,
        stencil: false,
        powerPreference: props.tier === 1 ? "low-power" : "high-performance",
      }}
      camera={
        overlay
          ? { position: [0, 15, 2.1], fov: OVERLAY_FOV, near: 0.1, far: 80 }
          : { position: [0, 7.6, 6.4], fov: 38, near: 0.1, far: 60 }
      }
      onCreated={({ camera }) => {
        if (overlay) camera.lookAt(0, 0, 0);
        else camera.lookAt(0, 0, 0.5);
      }}
      style={{
        touchAction: "none",
        pointerEvents: "none",
        background: "transparent",
      }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
