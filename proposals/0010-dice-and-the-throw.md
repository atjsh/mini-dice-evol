# Dice and the throw

* Proposal: [MD-0010](0010-dice-and-the-throw.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Draft**
* Depends on: [MD-0005](0005-roll-runs-and-regional-reveal.md), [MD-0009](0009-game-screen.md)
* Implementation: live demo at [`#/dice`](https://atjsh.github.io/mini-dice-evol/#/dice), engine in [`demo/src/dice/`](../demo/src/dice/)

## Summary

The player throws two 3D dice, by swiping up or by picking them up and letting go, and picks how the throw looks: five effects at launch, or Random. The dice move as real dice do: they fly under gravity, bounce, tip over their edges and come to rest wherever the throw takes them, on the felt of a dice tray. The server decides the faces; the client steers them without ever showing a die change, and the request goes out before anyone outside Seoul can read the roll.

## Motivation

| Need | Why |
|---|---|
| A throw that feels like real dice | V1's roll is a button and a text bubble. The first draft of this proposal animated keyframes: dice hovered, stopped in mid-air, sank into the board and always landed on the same spots. |
| No visible waiting | The result comes from Intake ([MD-0005](0005-roll-runs-and-regional-reveal.md)): about 60 ms nearby, seconds on a bad network. |
| Exact faces | The server decides the roll. Animation never may. |
| Low-end phones | Most players are on phones; many are cheap. |

## Design

### Input

| Input | Throws when | `TakeAction` goes out |
|---|---|---|
| Swipe up (touch) | The finger travels up at least 40 px | On release |
| Drag up (mouse) | Same | On release |
| Press, move, let go (Grab & Drop) | The finger or button is released | **On press**: any release throws, so the press commits |
| Space, Enter, ↑ | Key press on the focused stage | On the key press |

GSAP's Observer reads touch and pointer. A swipe's speed sets the throw's energy (0.7–1.3): how hard the dice are thrown, never the result.

**Grab & Drop.** When the next throw is Grab & Drop (Random decides before the press), pressing the stage picks the dice up and sends the request. The dice rise from where they lay and follow the finger or cursor on a spring: they lag, lean into the motion and sway a little. Letting go throws them with the speed and lean the spring gave them (up to 9 units/s across), spinning as hard as the hand moved; the reply is almost always in by then. A gentle drop hardly spins, so the dice cannot be steered in the air: their first bounce stays lively, spins them up, and they are steered in that hop. A key press lifts the dice for 200 ms and lets go. A press during the cooldown or a throw does nothing; a cancelled touch lets go where the dice are. Captions ("Still rolling…") count from the release. On tier 0 the 2D dice do not float; press and release still throws.

### Real dice

Each die is a rigid body: a unit cube with rounded edges, of unit mass. A throw is planned once per throw state (when it starts, when the reply comes, when it fails) as a chain of segments per die. Segment boundaries are always contacts or moments out of sight.

| Rule | Detail |
|---|---|
| Flight | A parabola under one gravity (60 die-widths/s², about a tenth of real, so throws read) and a constant spin. Only a contact changes velocity or spin. |
| Contact | An impulse at the corners actually touching the felt, the rim or the other die (sequential impulses, restitution and Coulomb friction). A corner hit kicks sideways and spins; a flat hit does not. The lowest point never goes below the felt. While the reply is out, contacts are lively (see Late replies). |
| Settling | Once a bounce is low, the die tips over its bottom edge onto the face nearest up, rocks back a little and lies flat, sliding to a stop. If the other die is in the way it falls onto another face, or is knocked aside and settles on a later contact. |
| Where it ends | Wherever the throw takes it, inside the rim. The next throw starts from there; scripted moves (a flick, a lift, a hop into the spoon) keep each die on its own side so the two never cross. |
| Purity | The plan is a function of the effect, the seed, where the dice lay, the release and the reply or failure time. Random numbers are drawn per die and per contact, so a later reply never changes what happened before it. Sampling a plan at a time is pure, so dropped frames and golden frames are free. |

### Late replies

| Reply | Thrown dice (Quick Drop, Grab & Drop) | Cup Slam | Spoon Catapult | Rune Circle |
|---|---|---|---|---|
| In flight (the usual 60 ms) | Steered in the air; they bounce and settle | Steered under the cup | Steered out of sight | Steered while hovering |
| Later, up to about 2 s | Contacts stay lively: each bounce is given at least a small hop, a fast spin and some travel (energy real dice would not have; it keeps them moving and steerable), and they rebound off the rim | The cup keeps sliding on the felt, busier after 1.5 s and 4 s | The dice stay up, out of sight | The dice keep hovering, spinning faster after 1.5 s and 4 s |
| Later still | They hop off the table towards the player, out of view, and are thrown back in once the reply is in | Same | Same | Same |
| Failed | They hop off the table and do not come back; [MD-0011](0011-waiting-states.md) shows Retry | The cup lifts on nothing | They do not come back | They drift towards the player and fade |

Nothing visible waits in place: while the reply is out, visible dice fly, tumble, rebound, hide or hover (the one magic effect). "Still rolling…" shows after 8 s.

![Slow reply](../diagrams/throw-slow-reply.png)

### Landing on the server's faces

Each die is drawn as `q(t) · S`: `q` is the physical turn, `S` one of the cube's 24 orientations. Turning a cube by one of its own symmetries leaves its shape unchanged, so `S` changes which pips are where and nothing else. `S` starts as no turn (the dice show the faces they lay on) and switches, once, to the turn that puts the server's faces on top at rest.

| Rule | Detail |
|---|---|
| When | Only while the die is out of sight (under the cup, above the view, off the table), or in flight spinning at least 1,500°/s with 30 ms of that blur on one side of the switch. Never blended: a blend passes through shapes that are not the cube's, which is how corners end up in the felt. |
| Before settling | A die only settles after its steering has switched. Until then its contacts stay lively. |
| Checked | The demo's tests (including 120 throws chained, each from where the last ended) ([`demo/tests/dice.test.ts`](../demo/tests/dice.test.ts)): all five effects × 36 face pairs × six reply times land flat on the right faces inside the tray; a sweep of reply times and failures never sinks a die, overlaps the dice, switches in plain view, settles before switching or changes the past; flight is pure gravity with constant spin; nothing jumps or pops. |

### Effects as data

![Effect data and the three runtimes](../diagrams/effect-pipeline.png)

| Rule | Detail |
|---|---|
| Shape | An effect names how its dice move (`toss`, `release`, `hover`, `cup`, `spoon`) and animates its props (cup, spoon, rune ring) with keyframe phases, cues (sound, haptic, UI) and particle bursts. Typed in [`effect.ts`](../demo/src/dice/effect.ts); becomes `dice_effect.proto` beside the existing protos. |
| Planner | The rigid-body planner ([`physics/`](../demo/src/dice/physics/)) is plain arithmetic with no engine and no dependencies, ported line for line to Swift and Kotlin. |
| Randomness | Mulberry32, integer-only, the same numbers on every platform |
| Renderers | Web: react-three-fiber, one canvas, loaded only for 3D tiers. Apple: RealityKit, with glTF converted to USDZ at build. Android: Filament. Each plays the same plan. |
| Parity | Golden frames: the demo's [`#/frames`](https://atjsh.github.io/mini-dice-evol/#/frames?effect=quickDrop&ts=0,160,470,600,800) route draws any throw frozen at given times. The planner is a small simulation: floating-point differences between platforms can, rarely, move a contact enough to change a bounce. Golden frames therefore compare the planned contacts and the final rest within a tolerance, on fixed seeds whose plans are far from those knife edges, rather than every pixel. Quantizing the state at each contact is the next step if parity tests show drift. The faces themselves never differ: the server decides them and the steering puts them up. |

### Launch effects

Chosen per device in settings, or Random. Random never repeats the last effect and skips heavy effects on tier 1 (none of the launch five is heavy).

| Effect | What happens | Frames (faces 4 + 5) |
|---|---|---|
| Cup Slam | The dice hop together; a dice cup comes down over them and slides in circles on the felt; it is slammed and lifted, and the dice lie at new spots, still rocking onto a face. Steered under the cup. | ![Cup Slam](../diagrams/throw-cup-slam.png) |
| Spoon Catapult | The dice hop into a wooden spoon's bowl, ride its arm up and are kicked out of sight; the arm twangs back. Once the reply is in, they fall back in from above, bounce and settle. | ![Spoon Catapult](../diagrams/throw-spoon-catapult.png) |
| Rune Circle | The one magic effect: a circle draws itself on the felt, lifts the dice and spins them; it lets go with a small push, and they fall, bounce and settle like real dice. | ![Rune Circle](../diagrams/throw-rune-circle.png) |
| Grab & Drop | Press to pick the dice up, move them, let go: they fall with the speed you gave them, bounce and roll. | ![Grab & Drop](../diagrams/throw-grab-drop.png) |
| Quick Drop | A flick off the felt, a tumble through the air, bounces and a roll onto a face. The lightest effect. | ![Quick Drop](../diagrams/throw-quick-drop.png) |

Grab & Drop while held: the dice trail the cursor and lean into the motion.

![Held dice](../diagrams/throw-held.png)

The effect picker:

![Effect picker](../diagrams/throw-picker.png)

**Catalogued for later:**
- Bowl Whirl, Flick Glove, Claw Capsule, Reel Roll, Dice Rocket, Pocket Portal, Storm Puff, Piñata Pop.
- Seasonal: a Seollal lucky pouch, a winter snow globe.

### The look

| Part | Detail |
|---|---|
| Dice | Ivory with a neutral matcap (lit from the top left, no lights); pips sunk into the faces with a bump map, the red 1 larger |
| Tray | Green dealer felt with fibre noise and a vignette, inside a raised wooden rim; the stage around it stays v1 black ([MD-0009](0009-game-screen.md)) |
| Shadows | Per die, a soft rounded square turned with the die: dense where it touches, wider and fainter as it rises, only on the felt |
| Props | An open dice cup with a lip; a hinged wooden spoon with a deep bowl; the rune ring lying on the felt |

### Device tiers

| Tier | Chosen when | Draws |
|---|---|---|
| T0 | Reduced motion, no WebGL2, or the WebGL context is lost twice (not yet in the demo) | 2D dice faces animated with GSAP; under reduced motion, the faces simply appear (150 ms crossfade) |
| T1 | Save-Data, ≤ 2 GB memory, ≤ 4 cores, or a known low-end GPU | Pixel density ≤ 1.25, no antialiasing, ≤ 20 particles |
| T2 | Default | Density ≤ 2, antialiasing, ≤ 60 particles |
| T3 | A known strong GPU | Density ≤ 2.5, antialiasing, ≤ 140 particles |

![Tier 0](../diagrams/throw-t0.png)

| Budget rule | Detail |
|---|---|
| One frame per display frame | The stage runs its own `requestAnimationFrame` loop and renders the canvas directly (`frameloop="never"`): one render per display refresh, with no second scheduling pass and no cap. GSAP's shared ticker is not used for the stage, because it skips frames above 240 Hz. |
| Idle is free | The loop renders only while something moves: a throw, held dice or particles. |
| Opaque canvas | No alpha and no stencil buffer, so the page never blends the canvas each frame; `high-performance` GPU except on tier 1. |
| Few draws | Both dice in one instanced mesh (one atlas, one matcap); both shadows in another; felt and rim one each; a prop at most two. 5 draw calls at rest, 7 at most. |
| Planning once | A throw whose start is scripted (Quick Drop's flick, a key press's lift, the props' windups) plans its physics when the script ends, by which time the reply is usually in: one plan per throw. A plan takes about 2 ms on a laptop. |
| No React per frame | The sampler writes matrices directly; React sees only start and finish. |
| Loading | three.js and react-three-fiber are one lazy chunk (about 240 KB gzipped), fetched when a 3D tier first needs it. T0 never loads it. |

Measured in headless Chrome (Apple M1 Pro):

| Check | Result |
|---|---|
| Vsync off, 1280 × 900 at density 2 | The stage draws exactly as many frames as the browser offers (about 700 per second) on tiers 1 and 3, while the dice are held and while they fly. On a real display, that is its refresh rate. |
| CPU slowed 6×, phone size, tier 1, a 60 ms reply | No frame over 34 ms for any effect, first throw or later |
| Same, a reply after 1.5 s | Quick Drop and Grab & Drop drop 1 to 3 frames (50–83 ms) while planning the late path; the other effects none |

Detection only picks the starting tier. The first throw's frame time may lower it, never raise it (not yet in the demo; the demo shows frames per second in the debug display).

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [R1](0001-v1-rule-parity.md#r1), [D1](0001-v1-rule-parity.md#d1) | Kept: two dice, the same odds. The animation never decides a face. |
| [R7](0001-v1-rule-parity.md#r7), [R9](0001-v1-rule-parity.md#r9) | Kept: the stage stays locked until the dice have settled, until 2 s after the previous receipt's Intake time, and while a required stop is unanswered. Intake enforces the same from the receipt ([MD-0005](0005-roll-runs-and-regional-reveal.md)). |

## Alternatives considered

| Alternative | Why not |
|---|---|
| Keyframed dice (this proposal's first draft) | Dice hovered while waiting, stopped and restarted in mid-air, sank into the board at contact and always came to rest on the same two spots. |
| A runtime physics engine (cannon-es, Rapier) with the result forced | Heavier on low-end phones, a dependency on three platforms, and not deterministic across them. |
| Clips baked offline from a physics engine | The plan's first idea. Not parametric: Grab & Drop releases anywhere at any speed, and chained clips cannot branch where a late reply needs them to. |
| Baked landing clips per face pair | 36 clips per effect per die to keep in parity; steering the orientation needs none. |
| Blending the steering over the landing | The blend passes through shapes that are not the cube's: the die sinks into the felt or floats. An instant switch inside a blur, or out of sight, changes nothing visible. |
| `@react-three/drei` | Large for what it adds here. |

## Open questions

- Shading parity between three.js, RealityKit and Filament: prototype the die material on all three first.
- Planner parity across platforms: whether quantizing state at contacts is needed (see Parity).
- Tier thresholds: calibrate on two or three real low-end Android phones.
- Sound: cues exist in the plan (each contact, the rim, the knock, the land); the sound set is not chosen.

## Revisions

- 2026-11-29: First draft, with the live demo and two concept studies (effects, cross-platform feasibility).
- 2026-11-29: Revised after an independent consistency review against MD-0002, MD-0005, MD-0006 and MD-0008.
- 2026-11-29: Meta effects (Under the Feed, Dice Council) and the fourth-wall rule removed at the owner's request. Grab & Drop added. The stage renders on its own animation-frame loop, uncapped.
- 2026-11-29: Real dice, after a review of every effect's frames and interaction. Rigid-body planning replaces keyframed dice; the steering switches only out of sight or inside a blur; late replies keep thrown dice tumbling, then off the table. Grab & Drop sends its request on press and holds the dice on a spring. Ivory dice with engraved pips, contact shadows and a felt tray (owner's choices: Rune Circle stays the one magic effect; dice keep rolling for about 2 s before leaving the table; the request goes out on press; felt inside the black stage).

## References

- Engine: [`sampler.ts`](../demo/src/dice/sampler.ts), [`physics/body.ts`](../demo/src/dice/physics/body.ts), [`physics/plan.ts`](../demo/src/dice/physics/plan.ts), [`physics/throws.ts`](../demo/src/dice/physics/throws.ts), [`cube.ts`](../demo/src/dice/cube.ts), [`faces.ts`](../demo/src/dice/faces.ts), [`effects/`](../demo/src/dice/effects/), [`stage/Scene3D.tsx`](../demo/src/dice/stage/Scene3D.tsx)
- [GSAP Observer](https://gsap.com/docs/v3/Plugins/Observer/), [react-three-fiber performance](https://r3f.docs.pmnd.rs/advanced/scaling-performance)
