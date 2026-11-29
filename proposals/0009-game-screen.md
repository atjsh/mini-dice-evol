# Game screen

* Proposal: [MD-0009](0009-game-screen.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Draft**
* Depends on: [MD-0002](0002-player-api.md), [MD-0010](0010-dice-and-the-throw.md), [MD-0011](0011-waiting-states.md), [MD-0012](0012-languages-and-currency.md)
* Implementation: live demo at [`#/game`](https://atjsh.github.io/mini-dice-evol/#/game), source in [`demo/src/routes/game.tsx`](../demo/src/routes/game.tsx)

## Summary

The rewrite keeps v1's one-screen layout: feed, stop strip, roll area. It gains a dice stage under the thumb, a new look, and cheap motion that makes every result feel like a reaction. V1's game look stays on the play surface, inside `mini-dice`'s shadcn preset for everything around it.

## Motivation

Players know v1's screen ([`reference/v1-screens`](../reference/v1-screens/README.md)): a chat-style feed, a strip of the next stops and one roll button. It works on any phone, so the rewrite keeps it. What it lacks is the moment of throwing: the roll is a button press and a text bubble.

## Design

| Phone | Tablet | Desktop |
|---|---|---|
| ![Phone](../diagrams/screen-phone.png) | ![Tablet](../diagrams/screen-tablet.png) | ![Desktop](../diagrams/screen-desktop.png) |

### Regions

| Region | Phone | Tablet and desktop | What it shows |
|---|---|---|---|
| Header | Top | Top | Cash in the display currency ([MD-0012](0012-languages-and-currency.md)), settings |
| Feed | Middle, scrolls | Left column | Results as cards from the game and bubbles from the player, as in v1 |
| Stop strip | Above the stage | Right column, above the stage | The current stop and the next six, with v1's art |
| Dice stage | Bottom, under the thumb | Right column, bottom | The 3D dice ([MD-0010](0010-dice-and-the-throw.md)); swipe up to throw, or pick them up and let go |

The roll button of v1 becomes the stage itself: the whole stage is the target, so a throw never needs aiming.

### Playful, cheaply

| Moment | Motion | Cost |
|---|---|---|
| A card arrives | Slides up with a small overshoot | One GSAP tween per card |
| Cash changes | The counter ticks to the new amount | One tween, number only |
| The token moves | The strip slides to the new stop | One staggered tween |
| The dice land | The sum pops above them | CSS keyframes |

Reduced motion turns all of these off. Nothing animates layout, so nothing forces a reflow per frame.

### The look

Two layers, both taken from what exists.

| Layer | Source | What it covers |
|---|---|---|
| App chrome | `mini-dice`'s shadcn preset: style `base-rhea`, base colour neutral, `@base-ui/react` primitives, `class-variance-authority`, lucide icons, light, dark and system themes (`packages/ui-ts-react` in the rewrite's monorepo; copied into [`demo/src/ui-kit`](../demo/src/ui-kit/)). Same tokens, same components. | Navigation, settings, sheets, menus, forms, the admin app |
| Game surface | V1's look ([`reference/v1-screens`](../reference/v1-screens/README.md)) | The feed, the stop strip and the dice stage |

| Game-surface element | V1 value |
|---|---|
| Surface | Black (`#000`); panels `#18181b` |
| Dice tray | Green dealer felt (`#1f4a3a`) inside a raised wooden rim, on the black stage: added so the dice's shadows and bounces read (owner's choice, 2026-11-29). The dice are ivory with engraved pips ([MD-0010](0010-dice-and-the-throw.md#the-look)). |
| Result cards | Zinc (`#3f3f46`), white text, rounded |
| The player's own bubbles | Slate (`#1e293b`), on the right |
| Roll button | Blue (`#1a5cff`); slate (`#64748b`) while rolling or locked. Now the label of the swipe target. |
| Gains, losses | Green and red text |
| Art | V1's 16 stop illustrations, unchanged |

The game surface stays dark in both themes, as v1 is; the chrome around it follows the theme. Touch targets are at least 44 px.

### Settings

![Settings](../diagrams/screen-settings.png)

| Setting | Kept | Default |
|---|---|---|
| Throw effect | Per device ([MD-0010](0010-dice-and-the-throw.md)) | Random |
| Language | The system's per-app language; no setting inside the app ([MD-0012](0012-languages-and-currency.md)) | Follows the device |
| Display currency | Per device | From the device's region |
| Reduced motion | Per device | Follows the system |
| Debug display | Per device, developer section ([MD-0011](0011-waiting-states.md)) | Off |

The notification center and ranking keep v1's place in the menu; their procedures are a later proposal.

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [C6](0001-v1-rule-parity.md#c6) | Changed: the feed is rendered from structured items in the player's language ([MD-0002](0002-player-api.md#feed-items)). |
| [R7](0001-v1-rule-parity.md#r7), [R9](0001-v1-rule-parity.md#r9) | Kept: the stage is locked during the cooldown and while a required stop is unanswered ([MD-0010](0010-dice-and-the-throw.md)). |

## Alternatives considered

| Alternative | Why not |
|---|---|
| A new look of its own (warm paper, outlined cards) | The first draft. Dropped by the owner for v1's game look inside the shadcn preset the rewrite already uses. |
| A board-first screen with the 28 stops drawn | More to render on low-end phones; the owner chose v1's layout. |
| The 3D dice only as an overlay during a throw | Loses the resting dice, which make the screen feel like a table. |

## Open questions

- Whether the game surface should get a light variant for the light theme.

## Revisions

- 2026-11-29: First draft, with the live demo.
- 2026-11-29: Revised after an independent consistency review against MD-0002, MD-0005, MD-0006 and MD-0008.
- 2026-11-29: The dice stage gets a felt tray inside the black surface, for MD-0010's real-dice throws.

## References

- Demo: [`demo/src/routes/game.tsx`](../demo/src/routes/game.tsx), [`demo/src/ui/Feed.tsx`](../demo/src/ui/Feed.tsx), [`demo/src/styles.css`](../demo/src/styles.css), [`demo/src/ui-kit/`](../demo/src/ui-kit/) (copied from `mini-dice`'s `packages/ui-ts-react`)
- V1 screens: [`reference/v1-screens/README.md`](../reference/v1-screens/README.md)
