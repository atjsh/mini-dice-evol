# Dice and the throw

* Proposal: [MD-0010](0010-dice-and-the-throw.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Draft**
* Depends on: [MD-0005](0005-roll-runs-and-regional-reveal.md), [MD-0009](0009-game-screen.md)
* Implementation: live demo at [`#/dice`](https://atjsh.github.io/mini-dice-evol/#/dice), engine in [`demo/src/dice/`](../demo/src/dice/)

## Summary

The player throws two 3D dice by swiping up, or by picking them up and letting go, and picks how the throw looks: five effects at launch, or Random. The throw starts the moment the finger lifts, when `TakeAction` is sent, before anyone outside Seoul can read the roll. A wait loop covers the trip to the edge, then a steered landing puts the server's faces on top, on every device tier.

## Motivation

| Need | Why |
|---|---|
| A throw that feels physical | V1's roll is a button and a text bubble. |
| No visible waiting | The result comes from Intake ([MD-0005](0005-roll-runs-and-regional-reveal.md)): about 60 ms nearby, seconds on a bad network. |
| Exact faces | The server decides the roll. Animation never may. |
| Low-end phones | Most players are on phones; many are cheap. |

## Design

### Input

| Input | Throws when | Energy |
|---|---|---|
| Swipe up (touch) | The finger travels up at least 40 px | From the release speed |
| Drag up (mouse) | Same | Same |
| Press, move, let go (Grab & Drop) | The finger or button is released, wherever it is | From the speed of the held dice |
| Space, Enter, ↑ | Key press on the focused stage | 1.0 |

GSAP's Observer reads touch and pointer. Energy is clamped to 0.7–1.3 and changes height, shake and loop size, never the result.

**Grab & Drop.** When the next throw is Grab & Drop (Random decides before the press), pressing the stage picks the dice up: they float under the finger or cursor and follow it. Letting go is the throw. The dice fall from where they were let go with the velocity they had, under gravity, bounce once and roll; then the usual wait loop and steered landing follow. Holding sends nothing: `TakeAction` goes out on release, like a swipe, so the held dice know no more than the player does.

| Rule | Detail |
|---|---|
| Hold plane | The dice float at a fixed height; the pointer is projected onto that plane. |
| Release velocity | Measured over the last 100 ms of movement; horizontal speed clamped to 4 units/s. Keyboard throws drop from the middle with no velocity. |
| Fall | Closed-form, so still pure data: gravity 24 units/s², one bounce with restitution 0.22, then a friction slide, kept inside the board. Golden frames and tests sample it like any track. |
| Not a throw | A press during the cooldown or a throw does nothing. Any release of held dice throws. |
| Tier 0 | The 2D dice do not float; press and release still throws. |

### One timeline for every effect

| Phase | Length | What happens |
|---|---|---|
| Windup | 220–800 ms | Starts the instant the gesture ends (Grab & Drop's windup is the fall), from the faces already showing; `TakeAction` goes out at the same moment |
| Wait loop | 320–380 ms per cycle, repeated | Covers the wait for Intake. At least 450 ms of throw in all, so a fast reply never cuts an effect short. Busier after 1.5 s and 4 s; "Still rolling…" after 8 s. |
| Touchdown | 640–760 ms | Starts at the first cycle boundary after the reply; ends on the server's faces (`landing` in the data) |
| Rest | — | The sum pops; screen readers hear "You rolled 4 and 5." |
| Fizzle | 400–600 ms | Instead of a touchdown, if the request failed: the dice come back. Intake may already have opened the ticket, so the client resends the same ticket and request ID; it gets the same roll, possibly already committed ([MD-0011](0011-waiting-states.md) shows Retry). |

### Landing on the server's faces

Each die is drawn as `outer(t) · S`. The effect animates `outer`; it always ends turned only about the vertical. `S` is one of the cube's 24 orientations, chosen so the server's face points up.

| Steering | When `S` changes | Effects |
|---|---|---|
| Hidden | While the dice are under a cup | Cup Slam |
| Off-screen | While the dice are out of view | Spoon Catapult |
| Spin-swap | Blended over the first 30% of the landing, while the dice spin faster than the eye reads (over 720°/s) | Rune Circle, Grab & Drop, Quick Drop |

Every loop cycle ends in the pose it began with: spins in a loop are whole turns. So leaving the loop at any cycle boundary is seamless. The demo's tests check all five effects × 36 face pairs × five reply times, Grab & Drop from several grab points and release velocities, that no visible die jumps at a phase boundary, and that the drawn die (`outer · S`) never snaps while it is on screen and not hidden ([`demo/tests/dice.test.ts`](../demo/tests/dice.test.ts)).

### Effects as data

![Effect data and the three runtimes](../diagrams/effect-pipeline.png)

| Rule | Detail |
|---|---|
| Shape | Phases of keyframe tracks (position, rotation, scale, opacity per node), whole-turn spins, cues (sound, haptic, UI) and particle bursts. Typed in [`effect.ts`](../demo/src/dice/effect.ts); becomes `dice_effect.proto` beside the existing protos. |
| Runtime | A pure sampler: pose = f(effect, time, seed). No state between frames, so dropped frames, seeking and golden frames are free. |
| Randomness | Mulberry32, integer-only, the same numbers on every platform |
| Renderers | Web: react-three-fiber, one canvas, loaded only for 3D tiers. Apple: RealityKit, with glTF converted to USDZ at build. Android: Filament. Each plays the same effect data. |
| Parity | Golden frames: the demo's [`#/frames`](https://atjsh.github.io/mini-dice-evol/#/frames?effect=cupSlam&ts=0,300,700,1060,1560) route draws any effect frozen at given times; each platform renders the same list and compares. |

### Launch effects

Chosen per device in settings, or Random. Random never repeats the last effect and skips heavy effects on tier 1 (none of the launch five is heavy).

| Effect | What happens | Frames (faces 4 + 5) |
|---|---|---|
| Cup Slam | Shake a cup, slam it down, lift | ![Cup Slam](../diagrams/throw-cup-slam.png) |
| Spoon Catapult | Flung off-screen; their shadows circle the board; they drop back in | ![Spoon Catapult](../diagrams/throw-spoon-catapult.png) |
| Rune Circle | A magic circle levitates the dice, then snaps them down | ![Rune Circle](../diagrams/throw-rune-circle.png) |
| Grab & Drop | Press to pick the dice up, move them, let go: they fall under gravity, bounce and roll | ![Grab & Drop](../diagrams/throw-grab-drop.png) |
| Quick Drop | Toss, spin, bounce. The lightest effect. | ![Quick Drop](../diagrams/throw-quick-drop.png) |

A slow reply, Cup Slam with the reply at 8 s: the cup shakes harder at 1.5 s and hops at 4 s, and lands at the first cycle after 8 s.

![Slow reply](../diagrams/throw-slow-reply.png)

Grab & Drop while held: the dice follow the cursor until they are let go.

![Held dice](../diagrams/throw-held.png)

The effect picker:

![Effect picker](../diagrams/throw-picker.png)

**Catalogued for later:**
- Bowl Whirl, Flick Glove, Claw Capsule, Reel Roll, Dice Rocket, Pocket Portal, Storm Puff, Piñata Pop.
- Seasonal: a Seollal lucky pouch, a winter snow globe.

### Device tiers

| Tier | Chosen when | Draws |
|---|---|---|
| T0 | Reduced motion, no WebGL2, or the WebGL context is lost twice (not yet in the demo) | 2D dice faces animated with GSAP; under reduced motion, the faces simply appear (150 ms crossfade) |
| T1 | Save-Data, ≤ 2 GB memory, ≤ 4 cores, or a known low-end GPU | Pixel density ≤ 1.25, no antialiasing, ≤ 20 particles, blob shadows |
| T2 | Default | Density ≤ 2, antialiasing, ≤ 60 particles |
| T3 | A known strong GPU | Density ≤ 2.5, antialiasing, ≤ 140 particles |

![Tier 0](../diagrams/throw-t0.png)

| Budget rule | Detail |
|---|---|
| One frame per display frame | The stage runs its own `requestAnimationFrame` loop and renders the canvas directly (`frameloop="never"`): one render per display refresh, with no second scheduling pass and no cap. GSAP's shared ticker is not used for the stage, because it skips frames above 240 Hz. |
| Idle is free | The loop renders only while something moves: a throw, held dice or particles. |
| Opaque canvas | No alpha and no stencil buffer, so the page never blends the canvas each frame; `high-performance` GPU except on tier 1. |
| One draw for both dice | One instanced mesh with a 3×2 texture atlas of the faces and a matcap material; no lights. |
| Cheap shadows | A blob per die, sized and faded by height |
| No React per frame | The sampler writes matrices directly; React sees only start and finish. |
| Loading | three.js and react-three-fiber are one lazy chunk (about 240 KB gzipped), fetched when a 3D tier first needs it. T0 never loads it. |

Measured in headless Chrome with vsync off (1280 × 900 at density 2, Apple M1 Pro): the stage draws exactly as many frames as the browser offers, about 710 per second at tier 1 and tier 3, both while the dice are held and while they fly, in 5 draw calls. Each frame's work (sample, matrices, render) fits in under 2 ms. On a real display that means the display's refresh rate.

Detection only picks the starting tier. The first throw's frame time may lower it, never raise it (not yet in the demo; the demo shows frames per second in the debug display).

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [R1](0001-v1-rule-parity.md#r1), [D1](0001-v1-rule-parity.md#d1) | Kept: two dice, the same odds. The animation never decides a face. |
| [R7](0001-v1-rule-parity.md#r7), [R9](0001-v1-rule-parity.md#r9) | Kept: the stage stays locked until the touchdown ends, until 2 s after the previous receipt's Intake time, and while a required stop is unanswered. Intake enforces the same from the receipt ([MD-0005](0005-roll-runs-and-regional-reveal.md)). |

## Alternatives considered

| Alternative | Why not |
|---|---|
| A physics engine with the result forced | Heavier on low-end phones and hard to make deterministic on three platforms. |
| Baked landing clips per face pair | 36 clips per effect per die to keep in parity; steering the orientation needs none. |
| Swapping pip textures at the end | Faces visibly change, and needs custom materials on all three runtimes. |
| `@react-three/drei` | Large for what it adds here. |

## Open questions

- Shading parity between three.js, RealityKit and Filament: prototype the die material on all three first.
- Tier thresholds: calibrate on two or three real low-end Android phones.
- Sound: cues exist in the data; the sound set is not chosen.

## Revisions

- 2026-11-29: First draft, with the live demo and two concept studies (effects, cross-platform feasibility).
- 2026-11-29: Revised after an independent consistency review against MD-0002, MD-0005, MD-0006 and MD-0008.
- 2026-11-29: Meta effects (Under the Feed, Dice Council) and the fourth-wall rule removed at the owner's request. Grab & Drop added. The stage renders on its own animation-frame loop, uncapped.

## References

- Engine: [`sampler.ts`](../demo/src/dice/sampler.ts), [`faces.ts`](../demo/src/dice/faces.ts), [`effects/`](../demo/src/dice/effects/), [`stage/Scene3D.tsx`](../demo/src/dice/stage/Scene3D.tsx)
- [GSAP Observer](https://gsap.com/docs/v3/Plugins/Observer/), [react-three-fiber performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
