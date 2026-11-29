# Glossary

One word per idea. Proposals link here instead of redefining terms. "V1 name" is what the v1 code or UI calls it; "Replaces" lists words earlier drafts used.

## The game

| Term | Meaning | V1 name | Replaces |
|---|---|---|---|
| **Stop** | One of the 28 positions on the board. | map stop, skill group, 칸 | square, landing |
| **Stop class** | How a stop treats the roll button: **automatic** (result comes with the roll), **optional** (a form appears, rolling stays open), **required** (rolling is locked until the player answers). | | |
| **Double** | Both dice show the same number. Moves the price of the player's shares. | 더블 | |
| **Lap** | Passing or landing on the start stop. Pays the lap reward. | map cycle | |
| **Cooldown** | The earliest time the next roll is allowed. | `canTossDiceAfter` | |
| **Land** | A stop a player can own for a limited time. | 토지 | parcel |
| **Toll** | Cash a visitor pays the owner of a land. | 통행료 | |
| **Takeover** | Buying a land whose ownership time has run out while someone else still holds it. | | |
| **Land sale** | One opportunity to buy a land: from the moment it becomes buyable until a draw awards it. | | parcel sale |
| **Cash** | A player's money, an integer of units. ₩ amounts in MD-0001 to MD-0008 are units; each device shows them in its display currency ([MD-0012](proposals/0012-languages-and-currency.md)). | 현금 | coins |
| **Shares** | The stock a player owns. One stock type at a time, with a price of its own per player. | 주식 | position, holding |
| **Pool** | A stop that collects a fee from visitors and pays the accumulated amount to one visitor. | money collection, 모임통장 | money pool |
| **Contribution** | One fee paid into a pool. | participant row | pool entry |
| **Coin toss** | The three stops where the player guesses coin flips for a doubling payout. | minigame | |
| **RPS** | Rock-paper-scissors against the previous player's move. | 가위바위보 | |
| **Feed** | The chat-style list of results on the game screen. | skill log messages | |
| **Activity** | A record that something another player did affected you. Shown in the feed summary and the notification center. | user activity, land event | |
| **Push** | A notification sent for an activity when the player is not online: Web Push in browsers, APNs on Apple, FCM on Android. | | |

## An action, from tap to result

| Term | Meaning | V1 name | Replaces |
|---|---|---|---|
| **Offer** | Something the server lets the player do right now, with the fields and limits it accepts. | allowed skill route, form message | offered action |
| **Input** | The values a player supplies for an offer. | skill param | action input |
| **Action** | A player's submission of an offer. | interaction | |
| **Request ID** | An ID the client generates for one intended action and reuses on every retry. | | |
| **Order** | An action Intake has queued and the primary has yet to apply. Its ID is the request ID. | | |
| **Receipt** | Intake's signed record of a submitted action: player, kind, decision point, Intake time, and for a ticket the cooldown, whether its stop must be answered, and a flip's outcome. Opening the next ticket needs it; a later order names an earlier one by it. | | pending receipt, intake receipt |
| **Decision point** | One stop visit, named by roll number, and for a coin toss one step of its ladder, named by roll and flip number. The first ticket opened there closes it. | | |
| **Intake time** | The time Intake accepted an action, inside its receipt. Breaks ties between choices; never decides between an opened ticket and a choice. | | |
| **Deadline** | The time after which a choice that never reached the primary can no longer take effect. Opened tickets have none. | | signed expiry |
| **Pending change** | What the client shows for an order before the primary confirms it. Its cash amount is the **pending spend**. | | provisional view, overlay, projected spend |
| **Snapshot** | A primary-signed copy of one player's confirmed state at a revision. | | confirmed snapshot, signed view |
| **Revision** | The counter that increases every time the primary commits a change to a player's state. | | |
| **Game view** | Everything the primary sends the client to render: snapshot, visible board, offers, feed items, order results and tickets. | message response | |
| **Entry** | An order the primary accepted into a draw. Order state `ENTERED`. | | registered order |
| **Hold** | Cash set aside for an entry until the draw decides. Held cash cannot be spent. | | reservation |
| **Draw** | The primary picking one winner at random among the entries of a land sale. | | |
| **Draw window** | The short period, two seconds to start with, that opens at the first entry of a land sale. | | claim window, sale window |
| **Cutoff** | The end of the draw window. Entries after it are rejected. | | sale cutoff |
| **Settle** | Record a draw's outcome in one transaction: owner, charge, released holds, every entrant's result. The command handler and the view handler settle due draws before doing anything else. | | |
| **Roll** | One press of the roll button: two dice, the move, the lap reward, a double's stock change and the landing stop's effect. Numbered per player. | dice toss | |
| **Roll values** | The dice and the stop's random values one roll uses. Fixed by the primary per player and roll number, stored, never drawn again. | | draw (for rolls) |
| **Roll ticket** | One roll, encrypted by the primary. Always holds the dice and the destination; holds the **effect** too when the landing stop touches only the player's own state and asks nothing. | | |
| **Flip ticket** | One coin-toss guess's outcome, encrypted the same way. | | |
| **Ticket** | A roll ticket or a flip ticket. | | |
| **Ticket chain** | The roll tickets one game view carries, in roll order. It ends with the first ticket without an effect. | | roll run |
| **Open** | Intake decrypting a ticket inside `TakeAction` and returning what it holds, only after the order is queued. Nothing else can read a ticket. | | reveal |
| **Choice** | An action that is not a ticket: a trade, a land entry, a coin-toss stop, an RPS move. | | |
| **Dual submit** | Two or more actions sent for one decision point, from one client or several devices, before either reaches the primary. | | |
| **Replay** | The primary recomputing one player's own state from their stored orders when an order arrives late. Same roll values, same rules. | | rebase |
| **Correction** | A shown amount the primary changed at commit: fire, or a loss clipped at ₩0, after another player's money arrived first. | | |

Order states: an opened ticket goes `OPENED` → `COMMITTED`. A choice goes `SUBMITTED` → `COMMITTED`, or for land `SUBMITTED` → `ENTERED` → `WON` or `LOST`; `REJECTED` and `EXPIRED` end a choice that never took effect. See [MD-0002](proposals/0002-player-api.md#order-states).

## Screen, dice and money

| Term | Meaning | V1 name | Replaces |
|---|---|---|---|
| **Dice stage** | The area at the bottom of the game screen where the dice rest and are thrown. The whole stage is the throw target. | roll button | |
| **Throw** | The gesture (swipe up, drag up, press and let go, Space, Enter, ↑) and the dice's motion that follows, to rest (or fizzle). `TakeAction` is sent when the finger lifts, or, for Grab & Drop, on the press ([MD-0010](proposals/0010-dice-and-the-throw.md#input)). | | |
| **Touchdown** | The part of a throw that brings the dice down onto the server's faces. Called `landing` in the effect data. | | |
| **Fizzle** | How a throw ends when its request failed: the dice come back; the client retries with the same ticket and request ID. | | |
| **Golden frame** | One frame of an effect frozen at a given time and seed, compared across platforms. | | |
| **Stop strip** | The row of the current stop and the next ones above the dice stage. | stop list | |
| **Card**, **bubble** | A result from the game (card, left) and the player's own action (bubble, right) in the feed. The "…" bubble is the game typing. | message | |
| **Layer** | One of the client's three kinds of state: confirmed, opened, pending ([MD-0002](proposals/0002-player-api.md#what-the-client-keeps)). | | |
| **Throw effect** | How a throw looks: one of five at launch, or Random. Chosen per device. | | |
| **Wait loop** | What a throw does until Intake's reply arrives: thrown dice keep tumbling (then leave the table), props keep moving (the cup slides, the dice hover or stay out of sight). | | |
| **Throw plan** | A throw's motion, planned once per throw state from the seed, where the dice lay, the release and the reply: flights and contacts for each die ([MD-0010](proposals/0010-dice-and-the-throw.md#real-dice)). | | |
| **Contact** | A die touching the felt, the rim or the other die: the only moment its velocity or spin may change. | | |
| **Steering** | The turn `S` (one of the cube's 24) that puts the server's face on top, switched once, instantly, while the die is out of sight or spinning too fast to read. It changes which pips are where, never the die's shape. | | |
| **Device tier** | T0 to T3: how much the dice stage draws on this device. T0 is 2D. | | |
| **Debug display** | Per-card chips with layer, order state and timings. Off by default. | | |
| **Catalog** | `i18n/<locale>.json`: every sentence of the game, in ICU MessageFormat. | | |
| **Unit** | The internal money unit: an integer, 1 unit = $0.001. V1's numbers carry over as units. | ₩ | |
| **Display currency** | The currency a device shows amounts in. From the region unless chosen. | | |
| **Rate table** | Admin-published, versioned exchange rates per US dollar, used only for display. | | |

## The system

| Term | Meaning |
|---|---|
| **v1** | The game in production today: one Event Function in Seoul, Supabase PostgreSQL in Seoul. |
| **Rewrite** | The new implementation in the `mini-dice` monorepo. TypeScript first; a Rust backend is planned later. |
| **Primary** | The Seoul Region, where every decision about cash, land and history is made. |
| **Edge** | The AWS locations near players where CloudFront runs Lambda@Edge. |
| **Intake** | The Lambda@Edge function that verifies an action, queues the order in its own Region, then opens a ticket or returns a pending change, and signs the receipt. |
| **Relay** | The SQS queue and Event Function in one AWS Region that carry orders from Intake to the command handler. One per Region with players. |
| **Command handler** | The Event Function in Seoul that applies orders: validates, deduplicates, applies the dual-submit rules, transacts. Called only by relays. |
| **View handler** | The Event Function in Seoul that returns game views, order status and tickets. Reached through the Seoul HTTP API. |
| **Presence** | A device telling the primary it is in the foreground. Used for pairing and to suppress push. |
| **Pairing** | Two devices of one player agreeing to exchange snapshots directly. |
| **Signaling** | The primary relaying connection-setup messages between paired devices. |

## AWS compute classes

AWS renamed and extended Lambda in 2026. In these proposals a function is always named by its class. "Lambda" alone means the Lambda service, never Lambda@Edge.

| Term | Meaning | Used for |
|---|---|---|
| **Event Function** | AWS's name for the original Lambda function: code that runs in one Region when invoked by an API call, an event source or a schedule. | Command handler, view handler, signaling, relays. TypeScript on `nodejs24.x` first, Rust on `provided.al2023` later. |
| **Lambda@Edge** | A function CloudFront runs near the viewer on a request or response. Node.js or Python only, authored in `us-east-1`, no environment variables. | Intake. Stays TypeScript. |
| **CloudFront Functions** | Small JavaScript run at edge locations on viewer events. Cannot read a request body; hash and HMAC only. | Nothing yet. A fit only for header-level checks. |
| **Regional function** | An Event Function deployed in a Region other than Seoul, by the test in [MD-0003](proposals/0003-regions-and-async-handoff.md#compute-classes). | The relays. |

Not used: Lambda Web Functions, Lambda MicroVMs, function URLs, Lambda Managed Instances, durable functions.
