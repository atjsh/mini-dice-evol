# V1 screens and play notes

Screenshots and observations from playing Mini Dice v1 (`b7f7d23`) on a local server with a local PostgreSQL database on 2026-11-29. Two test accounts, about 45 rolls. Dice were forced through a temporary patch in a throwaway clone so specific stops could be reached; nothing here touched production.

## Screens

| File | Shows |
|---|---|
| [01-start.jpg](01-start.jpg) | New account: ₩1,000 cash, empty feed, stop strip, roll button |
| [02-rps-and-pool.jpg](02-rps-and-pool.jpg) | Pool 3 pay-in, rock-paper-scissors choice, roll button locked, lap notification |
| [03-land-buy-form.jpg](03-land-buy-form.jpg) | Unowned land: price, toll, ownership time, name field, roll button still active |
| [04-coin-toss.jpg](04-coin-toss.jpg) | Coin toss (advanced): heads or tails links, roll button locked |
| [05-stock-buy.jpg](05-stock-buy.jpg) | Stock stop without shares: four stock cards, rules text |
| [06-forced-sale.jpg](06-forced-sale.jpg) | Odd double drops the price to ₩950 and forces the sale |
| [07-notifications-and-toll.jpg](07-notifications-and-toll.jpg) | "New notifications" summary, then a toll paid on another player's land |
| [08-notification-center.jpg](08-notification-center.jpg) | Notification center list |
| [09-ranking.jpg](09-ranking.jpg) | Ranking with 24-hour, weekly and all-time tabs |
| [10-stock-buy-more-or-sell.jpg](10-stock-buy-more-or-sell.jpg) | Stock stop with shares: buy more, or sell all |

## How the game presents itself

- **One screen.** A left panel (account, assets), a chat-style feed, a horizontal strip of the next 27 stops with their distance (`+3칸`), and one roll button.
- **Feed.** The player's actions are bubbles on the right (dice values, chosen move). The server's results are cards on the left, with the stop artwork on the first card of a landing.
- **Currency.** The UI shows ₩ amounts and calls the balance 현금 (cash). Only the landing page tagline says 코인 (coins). Assets = cash + stock valuation.
- **Roll button states.** `주사위 굴리기` (roll), `주사위를 굴리는 중…` (rolling), `먼저 칸을 마치세요` (finish this stop first).
- **Forms.** Land and stock forms are cards inside the feed. Once the player moves on, an old form collapses to `완료되었습니다` (done), whether or not it was submitted.
- **Comments.** Every stop ends with a comment block and a "comment on this stop" link.

## Behaviour observed (matches the code inventory unless noted)

| Area | Observed |
|---|---|
| First roll | Shows the welcome card only. No movement, no reward. |
| Automatic stops | Result arrives in the same response as the roll (part-time work +₩65,853, book +₩19,147, game dev −₩21,357, speeding −₩29,245). |
| Lap | Passing start adds a "new notifications" line: lap reward ₩10,000. |
| Rock-paper-scissors | Roll locked until a move is chosen. First opponent was the seeded `컴퓨터`. Loss −₩5,000. |
| Coin toss | Roll locked. After each correct guess the card offers stop (₩20,000, ₩40,000, …) or continue for double. A wrong guess pays nothing. |
| Land, unowned | Buy form with price, toll and "5분 0초" ownership time; roll stays available. Buying shows `'Harbor' 토지 구매에 성공했습니다`. |
| Land, own | "This land is already yours" and no charge. |
| Land, expired, other owner | Visitor pays the toll **and** is offered the purchase in the same landing. |
| Land, unexpired, other owner | Visitor pays the toll and sees the time it becomes buyable. |
| Stock, no shares | Four cards with price, double delta and the maximum affordable quantity. One stock type only. |
| Stock, with shares | Buy more at the current price, or sell all for the shown amount. |
| Doubles | Even double: `주가 ₩110 상승`. Odd double: `주가 -₩100 하락`. Shown in the roll bubble. |
| Boom stop | Price ₩5,010 → ₩9,719 in one landing. Without shares it says to come back with stock. |
| Forced sale | At ₩950 the shares were sold and ₩9,500 paid. The text says "₩1,000 or below"; the code triggers strictly below ₩1,000. |
| Pool 1 | With ten contributions the visitor withdrew ₩10,000; the contributor got a notification. |
| Pool 3 | Pay-in ₩10,000; text promises payout once ₩500,000 has accumulated. |
| Notifications | Other players' effects appear as a "new notifications" summary on the next roll (toll income, land taken over, pool payout, lap reward) and in the notification center. |
| Ranking | Ordered by balance; shows last activity. |
| Preferences | Nickname change, add login method, delete account, push notifications, log out. |

Local-only artefact: relative times showed "about 9 hours ago" for fresh events, a time-zone mismatch between the local database and the server process. Not checked against production.
