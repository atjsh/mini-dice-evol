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
import { REST, REST_YAW, TRAY_RADIUS, type DiceEffect } from "../effect.ts";
import { EFFECTS } from "../effects/index.ts";
import { orientationFor, type Face } from "../faces.ts";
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
import { HOLD_Y, type HoldState } from "./hold.ts";
import { blobShadow } from "./shadow.ts";
import {
  dieAtlas,
  dieNormal,
  feltTex,
  matcap,
  runeRing,
  shadowTex,
} from "./textures.ts";

/** Dealer felt inside the black stage (MD-0009, owner's choice). */
export const FELT = "#1f4a3a";

export interface StageStats {
  fps: number;
  draws: number;
}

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
}

/** Remaps a box's six face groups into the 3×2 atlas and merges them into one group. */
function atlasBox(): RoundedBoxGeometry {
  const geo = new RoundedBoxGeometry(1, 1, 1, 3, 0.14);
  const uv = geo.getAttribute("uv") as BufferAttribute;
  const index = geo.getIndex();
  // BoxGeometry's groups come in ATLAS_ORDER, so group g maps to atlas cell g.
  // RoundedBoxGeometry is not indexed: a group's range then counts vertices directly.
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
const hidden = new Matrix4().makeScale(0, 0, 0);
const toThree = (q: Quat) => q3.set(q[0], q[1], q[2], q[3]);

/** An open bowl: unit radius, 0.5 deep, with a rolled lip that catches the light. */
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

/** One shadow quad per die, with a per-die strength (`alpha`) the renderer writes each frame. */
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

/** Hinge, arm and the bowl's outside, merged into one geometry (one draw). */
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

/**
 * Ivory die material with tangent-space pip normals and geometric-normal horizon clamping:
 * a concave pip on a shadowed side face can darken (cavity shadow) but cannot catch direct
 * matcap highlights from behind the die.
 */
function dieMaterial(mc: CanvasTexture) {
  const m = new MeshMatcapMaterial({
    matcap: mc,
    map: dieAtlas(),
    // The pips are sunk into the faces.
    normalMap: dieNormal(),
    normalScale: new Vector2(0.85, 0.85),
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
  const mc = matcap();
  return {
    dieGeo: atlasBox(),
    dieMat: dieMaterial(mc),
    shadowGeo: shadowPlane(),
    shadowMat: shadowMaterial(),
    feltGeo: new CircleGeometry(TRAY_RADIUS, 72).rotateX(-Math.PI / 2),
    feltMat: new MeshBasicMaterial({ map: feltTex(FELT) }),
    // The tray's raised rim: the wall dice bounce off.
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
      matcap: mc,
      color: "#6b452b",
      side: DoubleSide,
    }),
    // A dice cup, mouth down: a tapered wall with a lip, open at the bottom. Its origin is
    // the mouth, on the felt. Inner radius 1.6 at die-top height, so both dice fit whatever
    // way they are turned.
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
      matcap: mc,
      color: "#ff6b5e",
      transparent: true,
      side: DoubleSide,
    }),
    // The spoon in two draws: its outside (hinge, arm, bowl) and the darker inside of the bowl.
    spoonGeo: spoonOutside(),
    spoonInGeo: bowl().scale(1.6, 1, 1).translate(0, -0.06, 1.55),
    woodMat: new MeshMatcapMaterial({ matcap: mc, color: "#c58444" }),
    woodInMat: new MeshMatcapMaterial({
      matcap: mc,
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
    // Turned once to face the fixed camera.
    sparkGeo: new PlaneGeometry(0.11, 0.11).rotateX(-0.87),
    sparkMat: new MeshBasicMaterial({
      color: "#ffffff",
      transparent: true,
      depthWrite: false,
    }),
  };
}

type Assets = ReturnType<typeof makeAssets>;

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
  /** Renders one frame now. Called at most once per animation frame. */
  draw: () => void;
  camera: Camera;
  onCue: (name: string, level: number) => void;
  restFaces: [Face, Face];
  rest?: [Pose, Pose] | null;
  cap: number;
  frozenAt?: number;
  hold?: RefObject<HoldState>;
}

/**
 * Runs once per display frame on its own requestAnimationFrame loop (GSAP's shared ticker skips
 * frames above 240 Hz); renders only while something moves. Returns a cleanup.
 */
function runDriver({
  assets,
  refs,
  controller,
  draw,
  camera,
  onCue,
  restFaces,
  rest,
  cap,
  frozenAt,
  hold,
}: DriverArgs): () => void {
  const particles: Particle[] = [];
  let lastT = 0;
  let lastId = -1;
  let settled = false;
  // A throw that already ended when the driver (re)starts, e.g. as the dice come to rest and
  // the resting pose changes: it is drawn at rest, its cues and bursts are not played again.
  const ended = controller.state;
  if (ended && ended.status !== "throwing") {
    lastId = ended.id;
    settled = true;
  }
  /** After a failed throw the dice are put back where they lay, fading in (ms), or null. */
  let returning: number | null = null;

  const apply = (
    f: Frame | null,
    effect: DiceEffect | null = null,
    fade = 1,
  ) => {
    const d = refs.dice.current;
    const s = refs.shadows.current;
    if (!d || !s) return;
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
      const sc = node?.scale ?? 1;
      if (op < 0.02) {
        d.setMatrixAt(i, hidden);
      } else {
        tmp.position.set(pos[0], pos[1], pos[2]);
        tmp.quaternion.copy(toThree(rot));
        tmp.scale.setScalar(sc);
        tmp.updateMatrix();
        d.setMatrixAt(i, tmp.matrix);
        opacity = Math.min(opacity, op);
      }
      // Blob shadow: from an explicit shadow track, else under the die and fading with height.
      const sn = f?.nodes[i ? "shadow1" : "shadow0"];
      if (sn?.animated) {
        tmp.position.set(sn.position[0], 0.012, sn.position[2]);
        tmp.scale.setScalar(1.3 * sn.scale);
        alpha.setX(i, sn.opacity);
      } else {
        const b = blobShadow(pos, op, sc);
        tmp.position.set(b.x, 0.012, b.z);
        tmp.scale.setScalar(b.alpha > 0.002 ? b.size : 0);
        alpha.setX(i, b.alpha);
      }
      // Square to the die: turned with its most level local axis.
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
      const on = Boolean(effect?.props.includes(name));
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

  const ray = new Raycaster();
  const ndc = new Vector2();
  const plane = new Plane(new Vector3(0, 1, 0), -HOLD_Y);
  const hit = new Vector3();
  let wasHeld = false;

  /**
   * Grab & Drop: the held dice follow the pointer on a spring (they lag, and rise from where
   * they lay), lean into the motion, and sway a little. What the spring does is what they
   * are let go with.
   */
  const holdFrame = (h: HoldState, now: number) => {
    const base = ([0, 1] as const).map((i) => ({
      p: rest?.[i]?.p ?? REST[i],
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
    // The pair's middle stays within 1.4 of the tray's, so both held dice stay in view
    // even on a narrow stage.
    const raw: Vec3 = ray.ray.intersectPlane(plane, hit)
      ? [hit.x, HOLD_Y, hit.z]
      : [0, HOLD_Y, 0];
    const rh = Math.hypot(raw[0], raw[2]);
    const c = clampHeld(
      rh > 1.4 ? [(raw[0] * 1.4) / rh, HOLD_Y, (raw[2] * 1.4) / rh] : raw,
    );
    const dt = Math.min(0.05, Math.max(0, (now - h.last) / 1000));
    h.last = now;
    // Critically damped (a touch under): ω 16 rad/s settles in about a quarter second.
    const w = 16;
    const zeta = 0.85;
    const steps = Math.max(1, Math.ceil(dt / 0.004));
    for (const i of [0, 1] as const) {
      const sway = Math.sin(now / (170 + i * 37) + i) * 0.06;
      const target: Vec3 = [
        // The pair kept along the line it lay on, so the two never cross.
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
    // Leaning into the motion: the top tips the way it moves (up to about 25°).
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
    };
    apply(sample(EFFECTS.grabDrop, held, 0), EFFECTS.grabDrop);
  };
  const tick = () => {
    const c = controller.state;
    const now =
      frozenAt !== undefined && c ? c.startedAt + frozenAt : performance.now();
    let render = false;
    const h = hold?.current;
    const throwing = c?.status === "throwing";
    const holding = Boolean(h?.active);
    if (holding) {
      // Held: the press has started the throw, but the dice are in the hand until let go.
      holdFrame(h!, now);
      wasHeld = true;
      render = true;
    } else if (wasHeld && !throwing) {
      // Let go without a throw (cooldown, too short): back to rest.
      wasHeld = false;
      apply(null);
      render = true;
    } else if (throwing) wasHeld = false;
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
      apply(sample(effect, c.th, t), effect);
      if (frozenAt === undefined) controller.tick(now);
      // A frozen frame is drawn once and then held.
      settled =
        frozenAt !== undefined || controller.state?.status !== "throwing";
      if (frozenAt === undefined && controller.state?.status === "failed")
        returning = now;
      render = true;
    } else if (returning !== null) {
      // The request failed and the dice left the table: put them back, fading in.
      const k = Math.min(1, (now - returning) / 350);
      apply(null, null, k);
      if (k >= 1) returning = null;
      render = true;
    }
    // Particles: stateless motion from their birth time.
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

  // The canvas may not be sized on the first call; draw the resting dice again on the next frames.
  apply(null);
  draw();
  let frames = 0;
  let raf = requestAnimationFrame(function warm() {
    if (!controller.state) apply(null);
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
}: Props) {
  const spec = TIERS[tier];
  const advance = useThree((s) => s.advance);
  const camera = useThree((s) => s.camera);
  const dice = useRef<InstancedMesh>(null);
  const shadows = useRef<InstancedMesh>(null);
  const sparks = useRef<InstancedMesh>(null);
  const cup = useRef<Mesh>(null);
  const spoon = useRef<Group>(null);
  const rune = useRef<Group>(null);

  const assets = useMemo(() => makeAssets(), []);

  useEffect(
    () => () => Object.values(assets).forEach((a) => a.dispose()),
    [assets],
  );

  // Everything per frame happens outside React: sample, write matrices, ask for a render.
  useEffect(
    () =>
      runDriver({
        assets,
        refs: { dice, shadows, sparks, cup, spoon, rune },
        controller,
        // frameloop="never": the driver renders exactly once per animation frame, only when
        // something moved, with no second scheduling pass.
        draw: () => advance(performance.now()),
        camera,
        onCue,
        restFaces,
        rest,
        cap: spec.particles,
        frozenAt,
        hold,
      }),
    [
      assets,
      controller,
      advance,
      camera,
      onCue,
      restFaces,
      rest,
      spec.particles,
      frozenAt,
      hold,
    ],
  );

  return (
    <>
      <color attach="background" args={["#000000"]} />
      <mesh geometry={assets.feltGeo} material={assets.feltMat} />
      <mesh geometry={assets.rimGeo} material={assets.rimMat} />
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
      <mesh
        ref={cup}
        geometry={assets.cupGeo}
        material={assets.cupMat}
        visible={false}
        renderOrder={4}
      />
      {/* A catapult spoon: hinged on the felt, its bowl towards the player. */}
      <group ref={spoon} visible={false}>
        <mesh geometry={assets.spoonGeo} material={assets.woodMat} />
        <mesh geometry={assets.spoonInGeo} material={assets.woodInMat} />
      </group>
      {/* The rune ring lies on the felt; its animated turn is about the vertical. */}
      <group ref={rune} visible={false}>
        <mesh
          geometry={assets.runeGeo}
          material={assets.runeMat}
          rotation-x={-Math.PI / 2}
        />
      </group>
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
      // Frames are drawn only while something moves, so a quiet half-second reports nothing.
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
  return (
    <Canvas
      frameloop="never"
      dpr={[1, spec.dprCap]}
      gl={{
        antialias: spec.antialias,
        // Opaque: no blending with the page behind the canvas on every frame.
        alpha: false,
        stencil: false,
        powerPreference: props.tier === 1 ? "low-power" : "high-performance",
      }}
      camera={{ position: [0, 7.6, 6.4], fov: 38, near: 0.1, far: 60 }}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0.5)}
      style={{ touchAction: "none" }}
    >
      <Stage {...props} />
    </Canvas>
  );
}
