# Mini Dice Evolution

Design proposals for the rewrite of [Mini Dice](https://www.mini-dice.com). Each proposal is one decision that can be accepted and built on its own. Terms are defined once in the [glossary](glossary.md); the rules for proposals are in [process.md](process.md).

![System overview](diagrams/system-overview.png)

## Today and after the rewrite

![V1 today and the rewrite side by side](diagrams/v1-today-vs-rewrite.png)

| | V1, in production | Rewrite |
|---|---|---|
| Clients | Web (React) | Web (React), Apple (SwiftUI), Android (Compose) |
| API | REST with JSON, one NestJS/Fastify app | Connect RPC, unary, binary Protobuf |
| Compute | One Event Function in Seoul behind an HTTP API | Intake on Lambda@Edge; a queue and relay in each Region with players; command handler, view handler and signaling as Event Functions in Seoul |
| Language | TypeScript on Node.js 24 | TypeScript on Node.js 24 first. A Rust backend is planned later. |
| Database | Supabase PostgreSQL in Seoul | The same database. Every action is one transaction. |
| Game rules | 28 stops, see [MD-0001](proposals/0001-v1-rule-parity.md) | Kept. Exploits and bugs fixed. |
| A roll | Decided in Seoul, answered from Seoul | Picked in Seoul ahead of time, sent encrypted, opened at the edge when submitted |
| Buying land | First request wins, answered at once. Overlapping requests can both be charged. | A two-second draw among everyone who entered |
| Notifications | Activity feed and Web Push | The same, plus draw results |
| Second device | Reload to catch up | Optional direct sync over WebRTC |

![Technology stack](diagrams/technology-stack.png)

## How a roll works

![Ticket chain](diagrams/ticket-chain.png)

1. Seoul picks each player's next rolls ahead of time and sends them in the game view as encrypted roll tickets ([MD-0005](proposals/0005-roll-runs-and-regional-reveal.md)).
2. A tap sends one ticket to Intake on Lambda@Edge. Intake queues the order in its own Region, then opens the ticket and returns the roll ([MD-0003](proposals/0003-regions-and-async-handoff.md)).
3. A relay carries the order to Seoul, which applies it. Competing actions are settled by Intake times, not arrival order ([MD-0006](proposals/0006-transactions-and-idempotency.md#dual-submits)).

What travels clear, signed or encrypted is in [MD-0002](proposals/0002-player-api.md#what-travels-and-in-what-form).

## Proposals

| ID | Proposal | Status | Depends on | In one line |
|---|---|---|---|---|
| [MD-0001](proposals/0001-v1-rule-parity.md) | V1 rule parity | Awaiting review | none | Every v1 rule with its numbers, and whether the rewrite keeps, fixes or drops it. |
| [MD-0002](proposals/0002-player-api.md) | Player API | Awaiting review | MD-0001 | Four Connect RPCs; what travels in what form; what the client keeps. |
| [MD-0003](proposals/0003-regions-and-async-handoff.md) | Edge intake and regional relay | Draft | MD-0002, MD-0006 | Intake answers at the edge; a queue in its Region carries the order to Seoul. |
| [MD-0004](proposals/0004-land-draw.md) | Land draw | Awaiting review | MD-0003 | Land goes to a random entrant after a two-second draw window. |
| [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md) | Roll tickets and ticket chains | Awaiting review | MD-0002, MD-0003, MD-0006 | Rolls are picked ahead, sent encrypted, and opened at the edge only when submitted. |
| [MD-0006](proposals/0006-transactions-and-idempotency.md) | Transactions and idempotency | Awaiting review | MD-0001 | One transaction per action, one result per request ID, and dual submits settled by rules. |
| [MD-0007](proposals/0007-two-device-sync.md) | Two-device sync | Awaiting review | MD-0002 | A player's devices exchange signed snapshots over WebRTC. |
| [MD-0008](proposals/0008-activity-feed-and-push.md) | Activity feed and push | Awaiting review | MD-0001 | V1's activity records and push, extended to draw results. |
| [MD-0009](proposals/0009-game-screen.md) | Game screen | Draft | MD-0002, MD-0010, MD-0011, MD-0012 | V1's layout, made playful, with a dice stage under the thumb. |
| [MD-0010](proposals/0010-dice-and-the-throw.md) | Dice and the throw | Draft | MD-0005, MD-0009 | Real dice: thrown by swipe, or picked up and let go; they fly, bounce and settle, always on the server's faces. |
| [MD-0011](proposals/0011-waiting-states.md) | Waiting states | Draft | MD-0002, MD-0005, MD-0006 | One "…" bubble for players; a debug display for developers. |
| [MD-0012](proposals/0012-languages-and-currency.md) | Languages and currency | Draft | MD-0002, MD-0008 | ICU catalogs for four targets; units of $0.001 shown in the player's currency. |

MD-0003 stays a draft until its spike passes the checks under [Before acceptance](proposals/0003-regions-and-async-handoff.md#before-acceptance).

Suggested build order: MD-0001, MD-0006, MD-0002, MD-0012, MD-0008, MD-0003, MD-0004, MD-0005, then MD-0009 to MD-0011 with MD-0007 in any order. The first four run in Seoul alone and already replace v1; MD-0002 says how its API behaves before the handoff exists.

## Live demo

**[atjsh.github.io/mini-dice-evol](https://atjsh.github.io/mini-dice-evol/)**: a working prototype of MD-0009 to MD-0012 in [`demo/`](demo/), built with the rewrite's web stack and its shadcn preset (React 19, Vite 8, three.js with react-three-fiber, GSAP, TanStack Router, Tailwind 4, `base-rhea` components, the same pinned versions) but without Bazel. A mock Intake and Seoul answer with adjustable delays.

| Page | Shows |
|---|---|
| [Game screen](https://atjsh.github.io/mini-dice-evol/#/game) | MD-0009 and MD-0011: the playful v1 layout, the "…" bubble, the debug display |
| [Dice](https://atjsh.github.io/mini-dice-evol/#/dice) | MD-0010: five effects, any reply delay, any device tier, forced faces |
| [Waiting states](https://atjsh.github.io/mini-dice-evol/#/states) | MD-0011: plain and debug display side by side |
| [Languages & money](https://atjsh.github.io/mini-dice-evol/#/i18n) | MD-0012: the device's language followed live; units shown in any currency; the rates editor |

```sh
cd demo
pnpm install
pnpm dev        # http://localhost:5173/mini-dice-evol/
pnpm test       # dice engine, currency and catalog checks
```

## Screens

| | |
|---|---|
| ![Phone](diagrams/screen-phone.png) | ![Cup Slam](diagrams/throw-cup-slam.png) ![Held dice](diagrams/throw-held.png) |

## Player scenarios

Each scenario is a storyboard: the player's screens above the calls behind them, with illustrative times.

| | Scenario | In |
|---|---|---|
| S1 | Opening the app | [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md#s1--opening-the-app) |
| S2 | Rolling through own-state stops | [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md#s2--rolling-through-own-state-stops) |
| S3 | Landing on another player's land | [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md#s3--landing-on-another-players-land) |
| S4 | Buying land while rolling on | [MD-0004](proposals/0004-land-draw.md#s4--buying-land-while-rolling-on) |
| S5 | Trading stock, then rolling | [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md#s5--trading-stock-then-rolling) |
| S6 | Coin toss | [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md#s6--coin-toss) |
| S7 | Rock-paper-scissors | [MD-0002](proposals/0002-player-api.md#a-choice-that-waits-on-seoul-rock-paper-scissors) |
| S8 | An amount corrected | [MD-0005](proposals/0005-roll-runs-and-regional-reveal.md#s8--an-amount-corrected) |
| S9 | One ticket, two devices | [MD-0006](proposals/0006-transactions-and-idempotency.md#s9--one-ticket-two-devices) |
| S10 | When something is down | [MD-0003](proposals/0003-regions-and-async-handoff.md#s10--when-something-is-down) |
| S11 | A stop and a flip sent together | [MD-0006](proposals/0006-transactions-and-idempotency.md#s11--a-stop-and-a-flip-sent-together) |

## Not written yet

- **Authentication.** Every request in these proposals is authenticated. How is a separate proposal.
- **Rust backend.** Planned after the TypeScript version ships. Every Event Function moves to Rust, the relays included; Intake stays TypeScript on Lambda@Edge ([MD-0003](proposals/0003-regions-and-async-handoff.md#compute-classes)).
- **Data migration and cutover.** Moving v1's tables and players to the rewrite, and what happens to the history table, which holds most of the database's size.
- **Ranking, comments, preferences and the notification center.** V1 features that need read and write RPCs of their own, beside the four play procedures in [MD-0002](proposals/0002-player-api.md).

## Layout

```
proposals/      numbered proposals and the template
glossary.md     the lexicon
process.md      statuses and rules
diagrams/       generated SVG and PNG
diagrams/src/   generator, specs, icons, demo capture script
demo/           live demo of MD-0009 to MD-0012 (Vite, no Bazel)
reference/      v1 screenshots, play notes and stop artwork
```

## Credits

AWS service and group symbols are [AWS Architecture Icons](https://aws.amazon.com/architecture/icons/). Software marks come from [Devicon](https://github.com/devicons/devicon/tree/v2.17.0) (MIT, licence in `diagrams/src/icons/tech/LICENSE`) and [Simple Icons](https://github.com/simple-icons/simple-icons/tree/14.15.0); the Linux mascot is by Larry Ewing. The world map uses [Natural Earth](https://www.naturalearthdata.com/) 1:110m land data. Stop artwork and screenshots are from Mini Dice v1, © Miyobi and the Mini Dice team.
