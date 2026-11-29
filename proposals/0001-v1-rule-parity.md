# V1 rule parity

* Proposal: [MD-0001](0001-v1-rule-parity.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Awaiting review**
* Baseline: Mini Dice v1 at `b7f7d23`. Stop rules are identical to public `atjsh/mini-dice-v1@d2036956`; push and preferences were added after it.
* Implementation: none yet

## Summary

Every Mini Dice v1 game rule, with exact numbers checked against source at `b7f7d23`. Each special behaviour gets a disposition for the rewrite: Keep, Fix or Drop. Other proposals cite rows here by ID instead of restating rules.

## Board

![The v1 board](../diagrams/v1-board.png)

Amounts are v1's ₩ values; the rewrite keeps the same numbers as units of $0.001 ([MD-0012](0012-languages-and-currency.md#the-internal-unit)). Ranges are inclusive whole numbers, drawn uniformly. **Effect in ticket** says whether the rewrite resolves the stop inside the roll ticket ([MD-0005](0005-roll-runs-and-regional-reveal.md#what-a-ticket-holds)). Where odds are listed, the remainder is no effect. Losses stop at ₩0 ([C2](#c2)).

| # | Art | Stop | v1 name | Class | Shared state touched | Effect on landing | Effect in ticket | ID |
|---|---|---|---|---|---|---|---|---|
| 0 | <img src="../reference/v1-stop-art/mapStarter.png" width="40" alt=""> | `mapStarter` | 시작 | automatic | none | +₩100,000 | yes | <a id="b0"></a>B0 |
| 1 |  | `carAccident` | 교통사고 | automatic | none | 85% lose: 다리 ₩3,000–8,000 (13.6%), 귀 ₩500–10,000 (13.6%), 팔 ₩14,000–33,000 (13.6%), 손톱 ₩1,000–3,000 (30.6%), 눈 ₩2,000–100,000 (13.6%) ([D8](#d8)) | yes | <a id="b1"></a>B1 |
| 2 | <img src="../reference/v1-stop-art/rps.png" width="40" alt=""> | `rps` | 가위바위보 | required | RPS row | Win +₩5,000, lose −₩5,000 ([G3](#g3)) | no | <a id="b2"></a>B2 |
| 3 | <img src="../reference/v1-stop-art/land1.png" width="40" alt=""> | `land1` | 토지 | optional | land | Toll ₩2,000, price ₩5,000 | no | <a id="b3"></a>B3 |
| 4 |  | `nightFood` | 야식 | automatic | none | 70% +₩1,000–50,000; 10% −₩1,000–50,000 | yes | <a id="b4"></a>B4 |
| 5 |  | `moneyCollection1` | 모임통장 | automatic | pool | Fee ₩1,000; collect at 10 contributions ([PC1](#pc1)) | no | <a id="b5"></a>B5 |
| 6 |  | `gameDev` | 게임개발 | automatic | none | 30% +₩50,000–200,000; 40% +₩10,000–50,000; 10% −₩1,000–50,000 | yes | <a id="b6"></a>B6 |
| 7 | <img src="../reference/v1-stop-art/pickedItem.png" width="40" alt=""> | `pickedItem` | 분실물발견 | automatic | none | 70% +₩10,000–80,000 | yes | <a id="b7"></a>B7 |
| 8 | <img src="../reference/v1-stop-art/fire.png" width="40" alt=""> | `fire` | 화재 | automatic | none | Lose a share of cash, rounded down: 1–3% (40%), 4–7% (4%), 7–10% (3%), 10–33% (3%) | yes | <a id="b8"></a>B8 |
| 9 | <img src="../reference/v1-stop-art/stock.png" width="40" alt=""> | `stock` | 주식 | optional | none | Trade one stock ([S3](#s3)–[S5](#s5)) | no | <a id="b9"></a>B9 |
| 10 | <img src="../reference/v1-stop-art/land2.png" width="40" alt=""> | `land2` | 토지 | optional | land | Toll ₩10,000, price ₩7,000 | no | <a id="b10"></a>B10 |
| 11 | <img src="../reference/v1-stop-art/minigameEasy.png" width="40" alt=""> | `minigameEasy` | 동전 던지기 중급 | required | none | Base ₩4,000, cap 3 ([G11](#g11)) | no | <a id="b11"></a>B11 |
| 12 |  | `lottery` | 동전 던지기 초급 | automatic | none | 50% +₩20,000–100,000 | yes | <a id="b12"></a>B12 |
| 13 | <img src="../reference/v1-stop-art/land3.png" width="40" alt=""> | `land3` | 황금토지 | optional | land | Toll ₩20,000, price ₩20,000 | no | <a id="b13"></a>B13 |
| 14 |  | `partTimeWork` | 아르바이트 | automatic | none | +₩20,000–90,000 | yes | <a id="b14"></a>B14 |
| 15 | <img src="../reference/v1-stop-art/land4.png" width="40" alt=""> | `land4` | 토지 | optional | land | Toll ₩5,000, price ₩4,000 | no | <a id="b15"></a>B15 |
| 16 | <img src="../reference/v1-stop-art/pickedWallet.png" width="40" alt=""> | `pickedWallet` | 지갑발견 | automatic | none | 80% +₩10,000–80,000 | yes | <a id="b16"></a>B16 |
| 17 |  | `moneyCollection2` | 기부 | automatic | pool | Fee ₩2,000; collect if cash < ₩1,000 ([PC2](#pc2)) | no | <a id="b17"></a>B17 |
| 18 |  | `book` | 책을 내다 | automatic | none | 90% +₩6,000–30,000 | yes | <a id="b18"></a>B18 |
| 19 | <img src="../reference/v1-stop-art/land5.png" width="40" alt=""> | `land5` | 토지 | optional | land | Toll ₩1,000, price ₩1,000 | no | <a id="b19"></a>B19 |
| 20 |  | `moneyCollection3` | 일확천금 노리기 | automatic | pool | Fee ₩10,000; collect at 50 contributions ([PC3](#pc3)) | no | <a id="b20"></a>B20 |
| 21 |  | `dragonMoney` | 용돈 | automatic | none | 85% +₩20,000–100,000 | yes | <a id="b21"></a>B21 |
| 22 |  | `fastCar` | 과속 | automatic | none | 90% −₩2,000–30,000 | yes | <a id="b22"></a>B22 |
| 23 | <img src="../reference/v1-stop-art/stockUp.png" width="40" alt=""> | `stockUp` | 호황기 | automatic | none | With shares: price +5–30% (70%) or +50–110% (30%) | yes | <a id="b23"></a>B23 |
| 24 | <img src="../reference/v1-stop-art/stockDown.png" width="40" alt=""> | `stockDown` | 대폭락 | automatic | none | With shares: price −5–20% (60%) or −30–50% (40%) ([S6](#s6)) | yes | <a id="b24"></a>B24 |
| 25 | <img src="../reference/v1-stop-art/minigameHard.png" width="40" alt=""> | `minigameHard` | 동전 던지기 고급 | required | none | Base ₩20,000, cap 8 ([G12](#g12)) | no | <a id="b25"></a>B25 |
| 26 | <img src="../reference/v1-stop-art/land6.png" width="40" alt=""> | `land6` | 토지 | optional | land | Toll ₩10,000, price ₩8,000 | no | <a id="b26"></a>B26 |
| 27 |  | `minigameInfinity` | 동전 던지기 무한 | required | none | Base ₩20,000, no cap ([G13](#g13)) | no | <a id="b27"></a>B27 |

## Roll

| ID | Topic | Rule |
|---|---|---|
| <a id="r1"></a>R1 | Dice | Two dice, each 1–6. |
| <a id="r2"></a>R2 | Movement | (position + sum) mod 28. Position is the stop of the player's latest feed item. |
| <a id="r3"></a>R3 | First roll | Shows the welcome card at B0 only: no movement, reward or cooldown. |
| <a id="r4"></a>R4 | Lap | +₩10,000 when position + sum ≥ 28, with an activity ([C7](#c7)). Landing on start also pays B0: +₩110,000. |
| <a id="r5"></a>R5 | Order | Lap, doubles, stop handler. |
| <a id="r6"></a>R6 | Doubles | Only with shares: an even double adds the stock's rise to its price, an odd one subtracts its fall ([SC1](#sc1)–[SC4](#sc4)). [S6](#s6) applies. No extra roll. |
| <a id="r7"></a>R7 | Cooldown | Landing on an automatic stop, a land or the stock stop sets the next roll 2 s later. |
| <a id="r8"></a>R8 | Skips | None after an RPS move, a finished coin toss or a successful stock transaction. A land purchase keeps it. |
| <a id="r9"></a>R9 | Roll gate | Needs an elapsed cooldown, no pending required stop and [C12](#c12). |
| <a id="r10"></a>R10 | Action gate | Only actions allowed at landing are accepted: land purchase, stock transaction, RPS move, coin-toss guess. |
| <a id="r11"></a>R11 | New account | ₩1,000, no stock, no position, may roll at once. |

## Land

| ID | Land | Stop | Price | Toll | Ownership time |
|---|---|---|---|---|---|
| <a id="lc1"></a>LC1 | `land1` | B3 | ₩5,000 | ₩2,000 | 300 s |
| <a id="lc2"></a>LC2 | `land2` | B10 | ₩7,000 | ₩10,000 | 300 s |
| <a id="lc3"></a>LC3 | `land3` | B13 | ₩20,000 | ₩20,000 | 600 s |
| <a id="lc4"></a>LC4 | `land4` | B15 | ₩4,000 | ₩5,000 | 300 s |
| <a id="lc5"></a>LC5 | `land5` | B19 | ₩1,000 | ₩1,000 | 300 s |
| <a id="lc6"></a>LC6 | `land6` | B26 | ₩8,000 | ₩10,000 | 300 s |

| ID | Topic | Rule |
|---|---|---|
| <a id="l1"></a>L1 | Own land | No toll, no offer, no renewal, expired or not. |
| <a id="l2"></a>L2 | Buyable | Never owned, or expired under another owner, with cash ≥ price + toll (read before the toll). |
| <a id="l3"></a>L3 | Not buyable | Unexpired under another owner, or too little cash. |
| <a id="l4"></a>L4 | Toll | Paid on every landing while another player is the recorded owner, even after expiry. The owner gets the full toll and an activity. |
| <a id="l5"></a>L5 | Purchase check | Not own, expired, cash ≥ price. |
| <a id="l6"></a>L6 | Purchase | Sets owner, name and expiry (now + ownership time). The price goes to nobody. |
| <a id="l7"></a>L7 | Takeover | The previous owner gets only an activity. |
| <a id="l8"></a>L8 | Offer | Rolling stays open. Buying does not close the offer. Every failure reads "another player bought it first". |
| <a id="l9"></a>L9 | Name | Form: 1–10 characters; server: any text. Unowned land shows as 운영자의 빈 토지, `land3` as 운영자의 빈 황금토지. |
| <a id="l10"></a>L10 | Comments | Each stop shows its 7 newest. A comment attaches to the stop of the latest feed item. The server checks neither the prompt's 100-character limit nor the once-per-visit flag. |

## Stock

| ID | id | Name | Ticker | Start price | Rise | Fall |
|---|---|---|---|---|---|---|
| <a id="sc1"></a>SC1 | 1 | 미니다이스 | MIDI | ₩5,000 | ₩110 | ₩100 |
| <a id="sc2"></a>SC2 | 2 | 메타페이스 | MTFC | ₩10,000 | ₩250 | ₩230 |
| <a id="sc3"></a>SC3 | 3 | 배플 | BPPL | ₩1,000,000 | ₩75,000 | ₩75,000 |
| <a id="sc4"></a>SC4 | 4 | 구골플러스 | GGPL | ₩25,000 | ₩500 | ₩400 |

| ID | Topic | Rule |
|---|---|---|
| <a id="s1"></a>S1 | Price | Private to each player. No market. |
| <a id="s2"></a>S2 | Shares | One stock type at a time. |
| <a id="s3"></a>S3 | Buy | Without shares: any affordable quantity at the start price, which becomes the player's price. |
| <a id="s4"></a>S4 | Buy more | With shares: any affordable quantity at the player's current price. |
| <a id="s5"></a>S5 | Sell all | Pays quantity × current price. No partial sale. |
| <a id="s6"></a>S6 | Forced sale | A change leaving the price below ₩1,000 sells all at the new price. |
| <a id="s7"></a>S7 | Changes | Only doubles ([R6](#r6)), B23 and B24 move a price. |
| <a id="s8"></a>S8 | Boom | B23: +5–30% (70%) or +50–110% (30%) of the price, rounded down. No cap. |
| <a id="s9"></a>S9 | Crash | B24: −5–20% (60%) or −30–50% (40%) of the price, rounded down. Then S6. |
| <a id="s10"></a>S10 | Per visit | One successful transaction closes the offer; a rejected one can be retried. Rolling stays open. |

## Pools

| ID | Pool | Stop | Fee | Pays the fee | Collects | Threshold | Skipped | Payout |
|---|---|---|---|---|---|---|---|---|
| <a id="pc1"></a>PC1 | 모임통장 | B5 | ₩1,000 | Cash ≥ ₩1,000, fewer than 10 | Cash ≥ ₩1,000, 10 or more | 10 contributions | Cash < ₩1,000, even when full | ₩1,000 × contributions, normally ₩10,000 |
| <a id="pc2"></a>PC2 | 기부 | B17 | ₩2,000 | Cash > ₩3,000 | Cash < ₩1,000, 1 or more | 1 contribution | Cash ₩1,000–3,000; cash < ₩1,000 with none | ₩2,000 × contributions |
| <a id="pc3"></a>PC3 | 일확천금 노리기 | B20 | ₩10,000 | Cash ≥ ₩10,000, fewer than 50 | Anyone, 50 or more | 50 contributions | Cash < ₩10,000, fewer than 50 | ₩10,000 × contributions, normally ₩500,000 |

| ID | Rule |
|---|---|
| <a id="p1"></a>P1 | One contribution per paying visit. Thresholds and payouts count all rows, including the visitor's own. |
| <a id="p2"></a>P2 | A player may have several contributions in a pool and collect them. |
| <a id="p3"></a>P3 | Collecting pays fee × contributions, clears the pool and charges the collector no fee. |
| <a id="p4"></a>P4 | Each distinct contributor other than the collector gets one activity: pool, collector, contribution count, amount. |

## Rock-paper-scissors

| ID | Rule |
|---|---|
| <a id="g1"></a>G1 | Landing blocks rolling until a move is sent. |
| <a id="g2"></a>G2 | The opponent is the last move sent by any player, kept with their name in one global row. With no row, 컴퓨터 plays at random. |
| <a id="g3"></a>G3 | Win +₩5,000, lose −₩5,000, draw ₩0. The opponent is neither affected nor notified. |
| <a id="g4"></a>G4 | The player's move replaces the row. The opponent's name and move are shown. |
| <a id="g5"></a>G5 | Any other value counts as a draw and is stored ([D31](#d31)). |

## Coin toss

| ID | Rule |
|---|---|
| <a id="g6"></a>G6 | Landing blocks rolling and issues a signed token: win count and a random id. |
| <a id="g7"></a>G7 | Each guess wins 50%. Heads or tails is cosmetic. |
| <a id="g8"></a>G8 | A win adds 1. Below the cap the player guesses again or stops. |
| <a id="g9"></a>G9 | Stopping, or reaching the cap, pays base × 2^(wins − 1). A stop at 0 wins is accepted and pays ₩0; the form never offers it. |
| <a id="g10"></a>G10 | A loss ends the stop: no payout, no cost. |

| ID | Stop | v1 name | Base | Cap | Payout by win count |
|---|---|---|---|---|---|
| <a id="g11"></a>G11 | B11 | 동전 던지기 중급 | ₩4,000 | 3 | ₩4,000, ₩8,000, ₩16,000 |
| <a id="g12"></a>G12 | B25 | 동전 던지기 고급 | ₩20,000 | 8 | ₩20,000, ₩40,000, ₩80,000, ₩160,000, ₩320,000, ₩640,000, ₩1,280,000, ₩2,560,000 |
| <a id="g13"></a>G13 | B27 | 동전 던지기 무한 | ₩20,000 | none | As G12, then doubling: ₩5,120,000 at 9, ₩10,240,000 at 10 |

## Cash, ranking, feed and notifications

| ID | Topic | Rule |
|---|---|---|
| <a id="c1"></a>C1 | Cash | One currency, whole numbers (BigInt), shown as ₩. |
| <a id="c2"></a>C2 | Zero floor | A change below ₩0 leaves ₩0. |
| <a id="c3"></a>C3 | Zero write skip | A result of exactly ₩0 is not saved; the old balance stays. |
| <a id="c4"></a>C4 | Ranking | Cash + quantity × stock price, descending. Deleted accounts are excluded. Tabs: accounts updated in 24 hours, 7 days, ever. |
| <a id="c5"></a>C5 | Feed | Each roll and each action appends one item: stop, input, result. |
| <a id="c6"></a>C6 | History | Re-rendered from stored results by the current rendering code. |
| <a id="c7"></a>C7 | Activity | Toll income ([L4](#l4)), takeover ([L7](#l7)), pool collection ([P4](#p4)), own lap ([R4](#r4)). |
| <a id="c8"></a>C8 | New notifications | Each roll or action response summarises, by kind, activities since the player's previous feed item. |
| <a id="c9"></a>C9 | Notification center | The 50 newest activities. None is ever marked read. |
| <a id="c10"></a>C10 | Push | Each activity sends a generic push to the recipient's active subscriptions, unless a heartbeat arrived within 2 minutes. |
| <a id="c11"></a>C11 | Names | Not unique. Copied into activities and the RPS row. |
| <a id="c12"></a>C12 | Signup | Rolling and actions need a completed signup. |

## Disposition

Evidence paths are relative to the repo root at `b7f7d23`: `S/` is `apps/server/src/`, `D/` is `apps/server/src/scenarios/d1/`.

| ID | v1 behaviour | Evidence | Disposition | What the rewrite does |
|---|---|---|---|---|
| <a id="d1"></a>D1 | Board, effects and odds ([B0](#b0)–[B27](#b27)) | `D/routes.ts:51-80` | **Keep** | Same. |
| <a id="d2"></a>D2 | First roll, lap reward and doubles ([R3](#r3), [R4](#r4), [R6](#r6)) | `S/dice-toss/dice-toss.service.ts:70-106,144-211` | **Keep** | Same. |
| <a id="d3"></a>D3 | Cooldown and skips ([R7](#r7), [R8](#r8)) | `S/scenarios/scenarios.commons.ts:8-20`, `D/skill-groups/rps/rps.service.ts:149-152`, `D/common/minigame/minigame.service.ts:162-165,187-190,210-213`, `D/skill-groups/stock/stock.service.ts:101-104,124-127,143-146` | **Keep** | Same. |
| <a id="d4"></a>D4 | Position comes from the latest feed item; an unknown stop gives −1 ([R2](#r2)) | `S/dice-toss/dice-toss.service.ts:60-68,193-197` | **Fix** | Position is stored. |
| <a id="d5"></a>D5 | Starting cash and zero floor ([R11](#r11), [C2](#c2)) | `S/user/user.service.ts:72,109-111` | **Keep** | Same. |
| <a id="d6"></a>D6 | Zero write skip ([C3](#c3)): a cost equal to the whole balance is free (stock, land, toll, pool 1 and pool 3 fees, RPS loss, a loss at B1, B4, B6 or B22) | `S/user/user.service.ts:108-112` | **Fix** | A change to ₩0 is saved. |
| <a id="d7"></a>D7 | Fire takes a percentage ([B8](#b8)) | `D/skill-groups/fire/fire.service.ts:15-54,73-95` | **Keep** | Same. |
| <a id="d8"></a>D8 | `carAccident` weights sum to 0.9; the helper gives the missing 0.1 to a random case, so real odds are 15% / 85% ([B1](#b1)) | `D/skill-groups/car-accident/car-accident.service.ts:89-98`, `S/common/random/weighted-random.ts:6-14`, `S/common/random/event-case-processing.ts:42-53` | **Keep** | Owner, 2026-11-29: the effective odds stand and are written down: 15% safe, 85% lose, the five injuries at 13.6%, 13.6%, 13.6%, 30.6% and 13.6% as listed in B1. |
| <a id="d9"></a>D9 | `lottery` is shown as 동전 던지기 초급, in series with 중급, 고급, 무한 ([B12](#b12)) | `D/skill-groups/lottery/lottery.skillgroup.ts:26-28,46-48`, `D/skill-groups/minigame-easy/minigame-easy.ts:32` | **Keep** | Same. |
| <a id="d10"></a>D10 | Toll after expiry ([L4](#l4)) | `D/common/land/land.service.ts:334-356` | **Keep** | Owner: the recorded owner collects tolls after expiry, until a draw settles a new owner ([MD-0004](0004-land-draw.md)). |
| <a id="d11"></a>D11 | No renewal ([L1](#l1)) | `D/common/land/land.service.ts:219-222,256-258` | **Keep** | Owner: the expired owner may not enter the draw for their own land until another player has bought it. Landing there does nothing; the player rolls on with the normal cooldown. |
| <a id="d12"></a>D12 | Landing needs price + toll, even when no toll is due; purchase needs price ([L2](#l2), [L5](#l5)) | `D/common/land/land.service.ts:225,270` | **Fix** | Owner: one rule, spendable cash ≥ price, checked once after any toll on this landing ([MD-0004](0004-land-draw.md)). |
| <a id="d13"></a>D13 | Price goes to nobody ([L6](#l6)) | `D/common/land/land.service.ts:295-299` | **Keep** | Owner: the price goes to nobody; it stays a money sink. |
| <a id="d14"></a>D14 | Takeover activity ([L7](#l7)) | `D/common/land/land.service.ts:301-314` | **Keep** | Same. |
| <a id="d15"></a>D15 | Full toll credited when the visitor has less ([L4](#l4), [C2](#c2)) | `D/common/land/land.service.ts:353-354` | **Fix** | Owner: the owner is credited only what the visitor paid; the activity says the toll was partly paid. |
| <a id="d16"></a>D16 | A non-buyable land keeps the previous stop's allowed actions ([R10](#r10)): the earlier land is bought or stock traded from here, and the feed item moves the player back | `D/common/land/land.service.ts:357-369`, `S/user-interaction-web/user-interaction-web.service.ts:58-63` | **Fix** | Actions apply only to the current visit. |
| <a id="d17"></a>D17 | Offer stays open after purchase; one message for every failure ([L8](#l8)) | `D/common/land/land.service.ts:377-393`, `D/common/land/land.skillgroup-methods.ts:211-213` | **Fix** | One purchase per visit; real failure reasons. |
| <a id="d18"></a>D18 | Name limit only in the form ([L9](#l9)) | `D/common/land/land.skillgroup-methods.ts:82-89` | **Fix** | Server enforces 1–10 characters. |
| <a id="d19"></a>D19 | Comment length and flag unchecked ([L10](#l10)) | `S/user-land-comment/user-land-comment.service.ts:31-33,47-52`, `S/user-land-comment/user-land-comment.controller.ts:2` | **Fix** | Server enforces 1–100 characters, once per visit. |
| <a id="d20"></a>D20 | Private price, reset on buy ([S1](#s1), [S3](#s3)) | `D/common/stock/stock.service.ts:74-83` | **Keep** | Same. |
| <a id="d21"></a>D21 | Forced sale below ₩1,000; text says "or below" ([S6](#s6)) | `D/common/stock/stock.service.ts:162`, `D/skill-groups/stock/stock.skillgroup.ts:219-221` | **Keep** | Owner: the forced sale triggers strictly below ₩1,000; the text is corrected to say so. |
| <a id="d22"></a>D22 | BPPL's fall exceeds ₩1,000: its price can go negative and the forced sale then removes cash | `D/common/stock/stock.service.ts:159-173`, `packages/shared-types/src/user/stock.ts:72-74` | **Fix** | A forced sale never takes cash. |
| <a id="d23"></a>D23 | Boom and crash ranges ([S8](#s8), [S9](#s9)) | `D/skill-groups/stock-up/stock-up.service.ts:15-32`, `D/skill-groups/stock-down/stock-down.service.ts:16-33` | **Keep** | Same. |
| <a id="d24"></a>D24 | One transaction per visit ([S10](#s10)) | `D/skill-groups/stock/stock.service.ts:101-104` | **Keep** | Same. |
| <a id="d25"></a>D25 | Buy-more form sends the literal text `maxBuyableAmount` as its maximum | `D/skill-groups/stock/stock.skillgroup.ts:72` | **Fix** | The form carries the real maximum. |
| <a id="d26"></a>D26 | Pool fees, thresholds, payouts and activities ([PC1](#pc1)–[PC3](#pc3), [P1](#p1), [P3](#p3), [P4](#p4)) | `D/skill-groups/money-collection-1/money-collection-1.service.ts:48-119`, `D/skill-groups/money-collection-2/money-collection-2.service.ts:53-129`, `D/skill-groups/money-collection-3/money-collection-3.service.ts:29-31,71-127` | **Keep** | Same. |
| <a id="d27"></a>D27 | Pool 3 pays any visitor; pool 1 skips one under ₩1,000 ([PC3](#pc3)) | `D/skill-groups/money-collection-3/money-collection-3.service.ts:57-75`, `D/skill-groups/money-collection-1/money-collection-1.service.ts:48-58` | **Keep** | Owner: pool 1 still skips a visitor under ₩1,000; pool 3 pays any visitor. |
| <a id="d28"></a>D28 | Several contributions per player, own ones included ([P2](#p2)) | `D/common/money-collection/common-money-collection.service.ts:34-41` | **Keep** | Owner: a player may hold several contributions in a pool, and their own count toward the threshold. |
| <a id="d29"></a>D29 | RPS rules ([G1](#g1)–[G4](#g4)) | `D/skill-groups/rps/rps.service.ts:98-160` | **Keep** | Same. |
| <a id="d30"></a>D30 | A player can meet their own previous move, which they know ([G2](#g2)) | `D/skill-groups/rps/rps.service.ts:73-88,129-136` | **Fix** | Owner: if the stored move is the player's own, the computer plays a random move instead. |
| <a id="d31"></a>D31 | Unvalidated move: a free draw, and the next player meets 컴퓨터 ([G5](#g5)) | `D/skill-groups/rps/rps.service.ts:45-58,80-82` | **Fix** | Only the three moves are accepted. |
| <a id="d32"></a>D32 | Coin toss rules and ladder ([G7](#g7)–[G13](#g13)) | `D/common/minigame/minigame.service.ts:76-94,175-208` | **Keep** | Same. |
| <a id="d33"></a>D33 | The token names no player, stop or visit and never expires: a saved one cashes at any later coin toss, above the cap ([G6](#g6)) | `D/common/minigame/minigame.service.ts:104-126,152-173` | **Fix** | Progress belongs to one visit and is used once. |
| <a id="d34"></a>D34 | Required stops never time out ([R9](#r9)) | `D/skill-groups/rps/rps.service.ts:115-122`, `D/common/minigame/minigame.service.ts:134-143` | **Keep** | Owner: a pending RPS or coin toss never expires. Expired flip tickets are reissued with the same values ([MD-0005](0005-roll-runs-and-regional-reveal.md#coin-toss)). |
| <a id="d35"></a>D35 | Push unless recently online ([C10](#c10)) | `S/push-notification/push-notification.service.ts:27,136-175` | **Keep** | Same. |
| <a id="d36"></a>D36 | Stored push preference is never read; subscriptions decide | `S/user-preference/entity/user-preference.entity.ts:49-55` | **Drop** | Not carried over. |
| <a id="d37"></a>D37 | Read flag never set ([C9](#c9)) | `S/user-activity/land-event.repository.ts:46-55` | **Fix** | Read state is recorded. |
| <a id="d38"></a>D38 | The summary's 14-day limit counts from the window start, so it never applies ([C8](#c8)) | `S/user-activity/land-event.repository.ts:76-85` | **Fix** | The limit counts from now. |
| <a id="d39"></a>D39 | History uses current code; an item for a removed stop fails ([C6](#c6)) | `S/recent-skill-logs/recent-skill-logs.service.ts:24-39`, `S/scenario-route-call/scenario-route-call.service.ts:38-40` | **Fix** | Old feed items stay readable. |
| <a id="d40"></a>D40 | Ranking ([C4](#c4)) | `S/profile/profile.service.ts:49-64` | **Keep** | Same. |
| <a id="d41"></a>D41 | Names ([C11](#c11)) | `S/user/entity/user.entity.ts:107-115` | **Keep** | Same. |
| <a id="d42"></a>D42 | Cash is read, then written, with no transaction or lock: parallel requests lose updates or pay twice | `S/user/user.service.ts:141-156` | **Fix** | [MD-0006](0006-transactions-and-idempotency.md). |
| <a id="d43"></a>D43 | The roll gate is read before the cooldown is set: parallel rolls all pass | `S/dice-toss/dice-toss.service.ts:136-137` | **Fix** | [MD-0006](0006-transactions-and-idempotency.md). |
| <a id="d44"></a>D44 | Pool collection, land purchase, coin toss and RPS check and pay in separate steps: parallel requests each pay | `D/skill-groups/money-collection-1/money-collection-1.service.ts:60-71`, `D/common/land/land.service.ts:254-299`, `D/common/minigame/minigame.service.ts:152-173`, `D/skill-groups/rps/rps.service.ts:129-152` | **Fix** | [MD-0006](0006-transactions-and-idempotency.md). |
| <a id="d45"></a>D45 | Ten routes with no stop handler or board position; unused art `bagger`, `travel`, `wait`, `witch` | `D/routes.ts:10-48` | **Drop** | Not carried over. |
| <a id="d46"></a>D46 | Unused ticker client, empty statistics service, commented-out fire cap, non-D1 cooldown | `S/upbit-api/upbit-api.service.ts:11`, `S/stat/stat.service.ts:8-16`, `D/skill-groups/fire/fire.service.ts:78-90`, `S/scenarios/scenarios.commons.ts:23-29` | **Drop** | Not carried over. |
| <a id="d47"></a>D47 | A dead push subscription is meant to be deactivated on 404 or 410, but the check reads the error message, which never holds the status ([C10](#c10)) | `S/push-notification/push-notification.service.ts:214-225` | **Fix** | Dead subscriptions are deactivated. |

## Revisions

- 2026-11-29: Every **Decide** row answered by the owner.

## References

All v1 paths are at `b7f7d23`.

- Play notes: [reference/v1-screens/README.md](../reference/v1-screens/README.md)
- Board and roll: `apps/server/src/scenarios/d1/routes.ts`, `apps/server/src/dice-toss/dice-toss.service.ts`, `apps/server/src/scenarios/scenarios.commons.ts`, `apps/server/src/user-interaction-web/user-interaction-web.service.ts`
- Randomness: `apps/server/src/common/random/{weighted-random,event-case-processing,random-number}.ts`
- Stop handlers: `apps/server/src/scenarios/d1/skill-groups/*/*.{service,skillgroup}.ts`, `apps/server/src/scenarios/d1/skill-groups/minigame-{easy,hard,infinity}/*.ts`
- Land: `apps/server/src/scenarios/d1/common/land/{land.service,land.skillgroup-methods,entity/land.entity}.ts`
- Stock: `apps/server/src/scenarios/d1/common/stock/stock.service.ts`, `packages/shared-types/src/user/stock.ts`
- Pools: `apps/server/src/scenarios/d1/common/money-collection/common-money-collection.service.ts`
- RPS and coin toss: `apps/server/src/scenarios/d1/common/rpsgame/common-rpsgame.service.ts`, `apps/server/src/scenarios/d1/common/minigame/{minigame.service,minigame.skillgroup}.ts`
- Cash and accounts: `apps/server/src/user/user.service.ts`, `apps/server/src/user/entity/user.entity.ts`
- Feed and comments: `apps/server/src/skill-log/skill-log.service.ts`, `apps/server/src/recent-skill-logs/recent-skill-logs.service.ts`, `apps/server/src/user-land-comment/{user-land-comment.service,user-land-comment.controller}.ts`
- Activities and push: `apps/server/src/user-activity/{user-activity.service,land-event.repository,land-event.controller}.ts`, `apps/server/src/scenarios/d1/land-event-groups/*/*.land-event.ts`, `apps/server/src/push-notification/push-notification.service.ts`, `apps/server/src/user-preference/entity/user-preference.entity.ts`
- Ranking: `apps/server/src/profile/{profile.service,profile.controller}.ts`, `apps/web/src/pages/Ranking.page.tsx`
- Unused code: `apps/server/src/upbit-api/upbit-api.service.ts`, `apps/server/src/stat/stat.service.ts`
- Stop art: `apps/web/public/stop-images/*.png`, copied to [reference/v1-stop-art](../reference/v1-stop-art)
