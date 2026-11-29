**Mini Dice: Postgres → DynamoDB migration assessment**

Assessed September 13, 2026. Repository: `mini-dice-v1`, commit `d203695` (May 16, 2026). Inputs: source code, the supplied 100-day CloudWatch aggregation, and your Supabase table estimates. This is a static assessment; I did not connect to the production database, execute CloudWatch queries, benchmark endpoints, or change the repository. The checked-out code is not proof of the deployed version.

**Recommendation: keep Postgres for the shared game state for now. Address historical-log growth first.**

Your current Supabase database bill is $0, so DynamoDB cannot reduce that database charge today. A migration could provide more storage headroom and remove SQL connection management, but those benefits must justify a rewrite of game consistency and query behavior. Worldwide active writes to an eventually consistent Global Table would be unsafe for the current shared game mechanics.

If you decide to move entirely to DynamoDB, first use ordinary regional Lambda and DynamoDB in one authoritative Region. Introduce Global Tables later for specific read or recovery needs. Route balance-changing operations, land ownership, pool payouts, and the shared rock-paper-scissors state to that authoritative Region. User-based Region assignment alone is insufficient: actions also modify other players and globally shared records.

**Your traffic export does not establish API call frequency.**

The JSON contains 268 matching log messages, across 24 qualifying minute bins and 18 daily buckets. The requested time range is 8,640,000 seconds, or 100 days. Dividing mechanically gives 80.4 matching messages per 30 days, but treating that as 80.4 API requests/month would be incorrect.

1. `filter apiCallCount > 4` discards every minute with zero through four matching messages. An absent date means no qualifying minutes, not necessarily no traffic.
2. `count(*)` counts messages, not requests. The code's request/response interceptor logs a controller name and handler, without a dedicated request URL field. For this endpoint the controller is `DiceTossController`; that does not match the case-sensitive, hyphenated `/dice-toss/` pattern.
3. NestJS emits startup route-registration messages containing `/dice-toss`. The app initializes Nest inside each fresh Lambda execution environment, so the query can count cold-start routing messages caused by requests to any endpoint. Error text can also match. The aggregation lacks raw messages, so I cannot establish which category produced the 268 records or reliably divide them by two.
4. `dateceil(minuteBin, 1d)` labels the upper day boundary; most minutes on one calendar day receive the following midnight label. Use `datefloor(@timestamp, 1d)` for start-of-day labeling and specify the intended timezone.
5. Map refreshes, interactions, profile reads, authentication, ranking, and notifications are outside this endpoint filter. A total Lambda invocation count would cover more than successful dice tosses.

Evidence: request/response logger (`mini-dice-v1/apps/server/src/logging/http-req-res-logger.interceptor.ts:18`), Lambda initialization (`mini-dice-v1/apps/server/src/nestjs-fastify/nestjs-fastify-lambda-handler.ts:10`), [NestJS 9.3.10 route-message definitions](https://github.com/nestjs/nest/blob/v9.3.10/packages/core/helpers/messages.ts), and [CloudWatch date functions](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_QuerySyntax-operations-functions.html).

The companion traffic queries (`outputs/traffic-validation-queries.md`) provide message classification, controller-level request counts, latency queries, and a database cross-check. Until those are run, the cost figures below are sensitivity scenarios, not a measured monthly forecast. Historical row counts do not establish current traffic either: their creation period, imports, and retention history are unknown.

**Storage is the immediate constraint worth investigating.**

| Table | Estimated rows | Reported size | Migration relevance |
|---|---:|---:|---|
| `tb_skill_log` | 915,537 | 444 MB | Dominant storage; per-user ordered history and current-position dependency |
| `tb_user_activity` | 107,478 | 29 MB | Per-user event history and notifications |
| `tb_user` | 8,743 | 2,632 kB | Accounts, balances, stock holdings, game permissions |
| `tb_refresh_token` | 6,218 | 848 kB | Token lookup and explicit expiry checks |
| `tb_user_land_comment` | 2,379 | 632 kB | Latest seven comments per land/skill group |
| `tb_money_collection_participant` | 50 | 136 kB | Shared contributions, including repeat contributions by one user |
| `tb_land` | 6 | 72 kB | Six globally shared ownership records |
| `tb_rpsgame` | 1 | 64 kB | Shared previous-player move |
| `migrations` | 1 | 32 kB | SQL migration metadata; normally not application data to copy |

Total: approximately 477 MB and 1,040,413 rows, or 1,040,412 application rows excluding `migrations`. Using 1,024 kB per MB gives 477.3125 MB; the supplied rounded labels do not establish precise byte sizes. Skill logs account for about 93% of the reported footprint; skill logs plus activity account for about 99%.

Supabase currently lists a 500 MB Free database allowance. Your estimates are close to that allowance, but do not establish exact remaining headroom: database-wide accounting includes objects absent from a table list, and reported units/rounding may differ. Check the actual database usage metric and `pg_database_size`. [Supabase pricing](https://supabase.com/pricing)

Postgres physical sizes include its own storage overhead and potentially indexes; they are not DynamoDB item sizes. Still, a sub-GB dataset suggests storage will be small relative to DynamoDB Standard's 25 GB free storage allowance per Region/payer, provided other tables have not consumed that allowance. Billable request usage and backups remain separate. [DynamoDB pricing](https://aws.amazon.com/dynamodb/pricing/)

**What the code actually does during gameplay.**

`POST /dice-toss` authenticates against the user table, changes comment permissions, reads the user and latest skill log, runs a scenario, writes a new skill log, queries activity since the previous log, reads the updated user, and loads seven comments with their authors. Scenarios can additionally alter balances, holdings, land, contributions, and other users' event records. Dice flow (`mini-dice-v1/apps/server/src/dice-toss/dice-toss.service.ts:128`)

A simple existing-player toss with no map cycle, stock adjustment, or cash reward, using a scenario that calls `setUserCanTossDice`, has six explicit repository read/query calls including JWT validation and four logical save calls. A reward adds another user read and save. These are source-level operations, not measured SQL statements or DynamoDB units: TypeORM saves can issue additional SQL, joins return multiple records, and a save may result in no changed row.

Two avoidable sources of amplification are visible:

- `findUserWithCache()` actually performs a repository query on every call; it does not read from a cache. Reuse validated user state within a request where safe, and combine related updates. A shared cross-request cache would introduce invalidation concerns for balances. User service (`mini-dice-v1/apps/server/src/user/user.service.ts:37`)
- After a successful toss, the browser requests a map refresh. The map resolves six land aliases, and each land loads its owner through an eager relation. In DynamoDB, a direct port would need six land items plus owner data, unless you deliberately denormalize it. Batch requests reduce network round trips, not the sum of billable item reads. Browser refresh (`mini-dice-v1/apps/web/src/libs/tdol-server/dice-toss-2/use-dice-toss.hook.tsx:83`), map aliases (`mini-dice-v1/apps/server/src/skill-group-lib/skill-group-aliases/skill-group-aliases.service.ts:22`), land relation (`mini-dice-v1/apps/server/src/scenarios/d1/common/land/entity/land.entity.ts:38`).

The logger also emits request headers, complete responses, and SQL logging is enabled. Measure CloudWatch ingestion before assuming database request charges dominate. If logging is reduced, retain structured request counts and timing, and redact credentials instead of recording complete headers. Logging configuration (`mini-dice-v1/apps/server/src/app.module.ts:55`)

**Migration fit by feature.**

This is a persistence rewrite, not a connection-string change. The existing NestJS endpoints and much of the scenario/rendering code can remain, while SQL repository operations, relationships, and transaction boundaries need deliberate replacement.

| Feature | DynamoDB approach | Required behavior work |
|---|---|---|
| User lookup and game state | Keyed item; conditional updates | Preserve exact integers, status checks, cooldowns, and atomic state transitions |
| OAuth and legacy IDs | Explicit provider/identity and legacy-ID mapping items | Conditional uniqueness; transaction for account linking/merging; preserve old `TU...` IDs |
| Refresh tokens | Keyed token item with expiry attribute | Continue checking expiry in code; handle revocation consistency |
| Skill logs and activity | User partition, timestamp plus unique-ID sort key | Descending latest-N queries and bounded range queries; cursor pagination |
| Land comments | Land partition and time-ordered comment items | Batch-fetch authors to preserve current usernames, or explicitly accept name snapshots |
| Land purchase and tolls | Conditional land update plus transactional balance changes | One winner, no duplicate charge, no partial debit/credit |
| Contribution pools | Pool/round header plus distinct contribution items | Atomic contribution/payout; preserve repeat contributions; durable notification processing |
| Shared RPS move | Versioned shared item | Coordinate previous-move consumption, next move, and reward |
| Leaderboard | Stored total wealth plus an index or ranked snapshot | SQL rank/window, page-number, and active-user filtering are not drop-in equivalents |
| Statistics/admin tooling | Separate offline history processing | Existing Postgres migration/admin code must be retired or adapted if Postgres is removed |

The biggest SQL mismatch is the leaderboard: `cash + stockAmount * stockPrice`, `row_number()`, sorting, optional `updatedAfter`, and numbered pages. A GSI can order a stored score, but cannot calculate the arithmetic or provide the existing SQL window function. GSIs are eventually consistent. Filtering an already paginated all-user leaderboard is also different from the present SQL, which filters users before assigning ranks. For a full migration, decide whether to preserve this with materialized snapshots or explicitly change the API to a cursor-based top list. A full user-table scan on every ranking request is a poor replacement. Leaderboard query (`mini-dice-v1/apps/server/src/profile/profile.service.ts:24`), [GSI behavior](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/GSI.html)

**Global consistency is the principal blocker, rather than capacity.**

The inspected game paths perform separate reads and saves; I found no surrounding multi-record game transaction or locking in those paths. Postgres currently has race/partial-update exposure too. A migration should repair those semantics, not reproduce them with a new driver.

- Land purchase checks expiry, saves ownership, and then subtracts the price separately. Two Regions can both read an expired land and accept a purchase before replication catches up. Land purchase (`mini-dice-v1/apps/server/src/scenarios/d1/common/land/land.service.ts:249`)
- Toll handling separately debits the visitor and credits the owner. `changeUserCash()` reads and then overwrites a balance, which can lose concurrent updates. Tolls (`mini-dice-v1/apps/server/src/scenarios/d1/common/land/land.service.ts:333`), balance mutation (`mini-dice-v1/apps/server/src/user/user.service.ts:143`)
- Pool payouts credit a winner, delete contributions, and emit notifications. The 50-contribution pool can exceed a 100-item transaction if contribution deletions and all notifications are included. The donation pool has no explicit participant cap in its code. Pool payout (`mini-dice-v1/apps/server/src/scenarios/d1/skill-groups/money-collection-3/money-collection-3.service.ts:67`)

MREC Global Tables reconcile simultaneous cross-Region changes with last-writer-wins. Conditional writes and transactions in one replica do not create worldwide serialization; replication can expose only part of a transaction in another Region. MRSC does not support transaction APIs and is restricted to three-Region configurations within supported geographic Region sets, so it does not solve this application's worldwide multi-record transactions. [Global Tables behavior](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html)

For a DynamoDB implementation, use conditional versions and `TransactWriteItems` in one Region. Combine multiple changes to the same user into one update; a transaction cannot target an item twice. Carry a client action ID and persist its outcome atomically so retries do not roll dice again or apply rewards twice. Use a pool round/version so only one payout succeeds, and put durable notification work in the winning transaction rather than making unbounded notification writes part of it. DynamoDB transactions support at most 100 distinct items and 4 MB. [Transaction rules](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)

Remote replicas may serve stale-tolerant displays. Reads that authorize spending or determine the next move should use the authoritative Region. Failover must fence the former writer and account for replication lag; nearest-Region routing is not sufficient. AWS documents this single-primary application pattern. [Write routing guidance](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-global-table-design.prescriptive-guidance.writemodes.html)

**Practical choices.**

| Scenario | Benefit | Assessment |
|---|---|---|
| Keep Supabase; improve queries and archive old history | Preserves $0 DB bill and relational game semantics; addresses dominant storage | Best first step |
| Move history to regional DynamoDB or object storage; keep relational game state | Gives logs independent storage growth with less game rewrite | Reasonable incremental experiment; cross-store writes require reconciliation |
| Move all active storage to one DynamoDB Region | Removes persistent SQL connections and gives usage-based throughput | Feasible, but requires the access-pattern and transaction changes above |
| Add MREC replicas with one authoritative writer | Adds stale-tolerant read locality or recovery copies | Consider only after the regional migration is correct and latency/recovery needs are measured |
| Accept game writes from every Region | Could reduce distance to a write endpoint | Do not use for the current shared-world semantics |

Archiving cannot simply delete old skill logs: the latest skill log currently determines the user's position and the activity-query boundary. Keep sufficient recent history and the last record for every user, or first materialize current position/last-log metadata in game state. Preserve the older records in a verified archive if they are needed for support or future statistics. A pure cold archive can be introduced without a second live database.

**A compact target model for a full regional migration.**

Keep regional game state and history separate only if that supports different retention or replication policies. Do not replicate every historical record merely because the UI is worldwide. Example keys below describe a design, not a schema already implemented:

| Data | Partition key | Sort key / attributes |
|---|---|---|
| User/account/game state | `USER#<uuid>` | `STATE`; balances, permissions, version, current route, last-log ID/date |
| Legacy ID mapping | `LEGACY#<old-id>` | `USER`; canonical UUID |
| OAuth identity mapping | `IDENTITY#<provider>#<identity-key>` | `USER`; canonical UUID; conditional creation |
| Token | `TOKEN#<token-hash>` | `TOKEN`; user ID and explicit expiry |
| Land | `LAND#<id>` | `STATE`; owner ID, expiry, version |
| Pool | `POOL#<id>` | `STATE`; current round, count/amount, version |
| Contribution | `POOL#<id>#ROUND#<round>` | `CONTRIBUTION#<uuid>`; user ID; keep repeats distinct |
| Shared RPS | `RPS#1` | `STATE`; move, player, version |
| Per-user skill history | `USER#<uuid>` | `LOG#<fixed-width-UTC-time>#<uuid>` |
| Per-user activity | `USER#<uuid>` | `EVENT#<fixed-width-UTC-time>#<uuid>` |
| Comments | `LAND#<skill-group-path>` | `COMMENT#<fixed-width-UTC-time>#<uuid>` |

Preserve UUIDs and exact integer values; do not coerce Postgres `bigint` balances to JavaScript floating-point numbers. Timestamp encoding must sort correctly. Large JSON records need an item-size check: DynamoDB's limit is 400 KB. Foreign-key/cascade behavior and ORM hooks must become explicit application behavior. For names currently fetched through joins, define whether the UI shows the current name or a historical snapshot. [DynamoDB constraints](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Constraints.html)

Use TTL for eventual cleanup only. Keep explicit refresh-token expiry checks. Land expiry also requires a conditional timestamp check; deleting a land item on TTL would remove data that the existing game continues to use after its purchase lock expires. TTL deletion is asynchronous, and its replication can consume writes in other Regions. [TTL behavior](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/TTL.html)

**Cost model using current regional prices.**

I read AWS's public DynamoDB price lists, published September 11, 2026. Standard on-demand prices in USD:

| Region | Million write / replicated-write units | Million read units | GB-month after free storage |
|---|---:|---:|---:|
| Seoul | $0.6800 | $0.1355 | $0.27075 |
| Northern Virginia | $0.6250 | $0.1250 | $0.25000 |
| Frankfurt | $0.7625 | $0.1525 | $0.30600 |

Sources: [Seoul AWS price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonDynamoDB/current/ap-northeast-2/index.json), [Virginia AWS price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonDynamoDB/current/us-east-1/index.json), [Frankfurt AWS price list](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonDynamoDB/current/eu-central-1/index.json). The companion cost model (`outputs/migration-cost-model.json`) retains the extracted rates and assumptions.

For sensitivity analysis, allocate **10 billable read units and 10 billable write units per gameplay action**, including an allowance for ordinary follow-up work. For the three-Region column, allocate 10 write units in each Region and charge all 10 reads in Seoul for a consistent comparison. These are chosen capacity budgets, not measured DynamoDB consumption or guaranteed upper bounds. The action unit is not equivalent to a single HTTP request. Actual transaction overhead, item sizes, indexes, owner lookups, pool fan-out, and retries must fit within that budget or be added. If the effective units double, the corresponding request cost doubles.

| Assumed actions/month | Seoul only, DB requests | Seoul + Virginia + Frankfurt, DB requests |
|---|---:|---:|
| 1,000 | $0.0082 | $0.0220 |
| 10,000 | $0.0816 | $0.2203 |
| 100,000 | $0.8155 | $2.2030 |
| 1,000,000 | $8.1550 | $22.0300 |

Formula for Seoul: `actions × (10 × 0.6800 + 10 × 0.1355) / 1,000,000`.

Formula for three Regions: `actions × (10 × (0.6800 + 0.6250 + 0.7625) + 10 × 0.1355) / 1,000,000`.

Read traffic distributed between replicas is billed at the region serving it; it is not automatically multiplied by replica count. Writes are billed in each replica. Transactional writes consume more units than ordinary writes, and GSI changes add separate consumption. AWS currently states that Global Tables replication itself has no cross-Region data-transfer fee. Application traffic between Regions is separate. [Global Tables billing](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/global-tables-billing.html)

The table excludes Lambda execution, API Gateway, CloudFront/Lambda@Edge, logs, networking, non-gameplay endpoints, background jobs, PITR/backups, and taxes. It is not a total AWS bill. At very small usage those other charges or fixed optional services can exceed DynamoDB request charges.

For the initial load, 1,040,412 ordinary one-unit item writes to Seoul would cost about **$0.71**, assuming one target item per application row, every item at most 1 KB, and no indexes, retries, transactions, or additional mapping records. This is an illustration; sample actual serialized items first. If an already loaded table of 0.5 GB were then replicated to Virginia and Frankfurt, their published restore rates imply about **$0.17 combined** for the replica initialization, before other costs. Loading empty global replicas directly instead bills writes in every Region. PostgreSQL's 477 MB footprint cannot be used as an exact target size or request-unit measure.

**Lambda@Edge is not required for this migration.**

The current server is a NestJS/Fastify app behind API Gateway HTTP API, running as one regional Lambda. Its deployment packages an `.env` file; the app maintains a warm handler. Moving the whole server to Lambda@Edge would be a separate runtime/deployment project. Edge code still calls a regional DynamoDB endpoint and waits for that network round trip. Lambda@Edge has its own restrictions and charges. Current deployment (`mini-dice-v1/apps/server/serverless.yml:1`), [Lambda@Edge restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-edge-function-restrictions.html), [Lambda pricing](https://aws.amazon.com/lambda/pricing/)

Use CloudFront for static assets and suitable public GET responses. Keep personalized dice/interaction POSTs and authoritative reads routed to the game Region. For a truly local-write global game, first decide whether the product can split into independent regional worlds; that is a game-design change, not a replica configuration.

**A reviewable migration sequence, if you choose the full move.**

1. Validate the deployed code/schema, actual request counts, endpoint mix, p95 latency, database Region, and database size. The source includes statistics/admin entities not in your nine-table inventory, and the skill-log entity does not account for all eight reported columns. Export actual DDL before designing the data conversion.
2. Define land/pool/balance invariants, request idempotency, leaderboard freshness/pagination, and history retention. Fix transactional boundaries in the authoritative backend.
3. Implement one regional persistence path and test deterministic replay, concurrent purchases, duplicate payouts, duplicate requests, token expiry, account merges, and integers beyond JavaScript's safe-integer range. Include actual production-shaped JSON sizes and pool fan-out.
4. Take a consistent export and import to an isolated DynamoDB table. Preserve canonical and legacy IDs. Validate per-entity counts, per-user latest position and history, balances, pool contributions, land owners, expiry, ranking output, and sampled payload hashes.
5. At this dataset size, consider a short maintenance-window cutover if acceptable: stop writes, take a final consistent snapshot/delta, reconcile, then switch the backend. If uninterrupted writes are required, durable change capture and replay add a separate workstream; naive dual writes are insufficient.
6. Define rollback before enabling new writes. Returning to a frozen Postgres snapshot after DynamoDB has accepted new game actions would discard them; capture/reconcile the post-cutover changes first. Keep the old database and exports until acceptance checks pass.
7. Add replicas only for demonstrated read-latency or recovery requirements, with an explicit single-writer failover plan. Measure `ReturnConsumedCapacity` and revise the cost model using real units per endpoint.

The clearest current decision is to validate traffic and reclaim history headroom while preserving the relational game engine. Full DynamoDB is technically feasible and likely inexpensive in service charges at modest traffic, but the engineering and correctness work is substantially larger than the data-copy cost.
