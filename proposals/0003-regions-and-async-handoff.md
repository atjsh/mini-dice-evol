# Edge intake and regional relay

* Proposal: [MD-0003](0003-regions-and-async-handoff.md)
* Authors: [atjsh](https://github.com/atjsh)
* Status: **Draft**
* Depends on: [MD-0002](0002-player-api.md), [MD-0006](0006-transactions-and-idempotency.md)
* Implementation: none yet

## Summary

Players submit actions to Intake, a Lambda@Edge function near them. Intake verifies the action, writes the order to a queue in the AWS Region it is running in, and answers at once: a receipt, a pending change, or a roll it has just decrypted ([MD-0005](0005-roll-runs-and-regional-reveal.md)). A relay in that Region forwards the order to Seoul, where Event Functions alone decide cash, land and history. V1's Seoul function and Supabase database stay where they are.

## Motivation

V1 answers every request from Seoul, so a player in Europe or the Americas waits a full round trip plus database time on each tap. Earlier studies ruled out moving or replicating the database (see Alternatives). So the edge has to answer without waiting on Seoul at all.

| Option | What the edge waits for |
|---|---|
| `Invoke` the command handler and wait for `202` (previous revision) | One round trip from the edge to Lambda in Seoul. The "fast" receipt is no faster than v1. |
| `Invoke` without waiting | Not reliable: Lambda may freeze work still running after the handler returns. |
| **`SendMessage` to a queue in the edge's own Region** | One call inside that Region. The order is then stored redundantly until Seoul applies it. |

## Design

![System overview](../diagrams/system-overview.png)

| Step | What happens |
|---|---|
| 1 | The client calls one hostname. Route 53 aliases it to one CloudFront distribution. Caching is off for every RPC. |
| 2 | On the `TakeAction` path CloudFront runs Intake, a Lambda@Edge function, on the origin request near the player. Intake answers; no origin is contacted. |
| 3 | Intake verifies, then calls `SendMessage` on the relay queue in its own Region. Only after that succeeds does it return what a ticket holds, sign the receipt and reply. |
| 4 | The relay function in that Region reads the queue and calls the command handler in Seoul synchronously. If the call fails, the message returns to the queue and is tried again. |
| 5 | The command handler applies the order in one PostgreSQL transaction, by the rules in [MD-0006](0006-transactions-and-idempotency.md). |
| 6 | `GetGameView`, `GetOrderStatus` and `ExchangeSignals` go to the HTTP API in Seoul. |
| 7 | The view handler reads confirmed state and issues tickets. Like the command handler, it first settles whatever land draw is due. |

### What carries over from v1

| | V1 today | Rewrite |
|---|---|---|
| Primary Region | Seoul, `ap-northeast-2` | Same |
| Database | Supabase PostgreSQL in Seoul, TLS verified against the project CA | Same, through the transaction pooler |
| Entry | API Gateway HTTP API, payload 2.0 | Same in Seoul, behind CloudFront |
| Runtime | One Event Function, `nodejs24.x`, esbuild bundle | Several Event Functions, same runtime and bundler; Rust later |
| Framework | NestJS on Fastify | Connect handlers |

### Compute classes

AWS now offers several kinds of function. Each component gets the lightest class that can do its job. [`reference/aws-lambda-classes.md`](../reference/aws-lambda-classes.md) has the facts behind this table.

| Component | Class | Why nothing lighter |
|---|---|---|
| Path routing | None: CloudFront cache behaviors | No code needed. |
| Intake | **Lambda@Edge** | CloudFront Functions cannot read a POST body and cannot decrypt. |
| Relay queue | **SQS standard**, one per Region | Keeps an order until Seoul applies it. |
| Relay | **Event Function**, one per Region | Lambda@Edge cannot be an event source target. |
| Command handler | **Event Function**, Seoul | Lambda@Edge runs Node.js or Python only, with no VPC or environment variables, and away from the database. This is the heart of the Rust rewrite. |
| View handler | **Event Function**, Seoul | Holds a PostgreSQL connection, the snapshot signing key and the ticket key. |
| Signaling | **Event Function**, Seoul | Same. |

Rule for anything outside Seoul: Rust Event Functions and Lambda@Edge may run side by side in a Region, but where no feature outside Seoul needs Rust, everything there collapses to Lambda@Edge. A feature earns a regional Event Function only if one of these holds:

1. It must share rule code with the Seoul Rust crates, and a second TypeScript copy would be a correctness risk.
2. It exceeds Lambda@Edge's limits: 30 seconds, a 1 MB request body, no environment variables, no VPC, x86 only.
3. It must be an async-invoke, event-source or schedule target in that Region, or keep state there.

Intake meets none of these: it checks signatures, compares inputs with limits the signed offer carries, sends one message, decrypts a ticket and signs a receipt. The relay meets point 3, so every Region with players gets one small stack: a queue and a relay function. Neither has a fixed monthly cost.

**Rust.** Each Event Function, the relay included, moves from `nodejs24.x` to Rust on `provided.al2023`, arm64, one at a time, with no change to how it is called. Intake stays TypeScript for good: Lambda@Edge runs only Node.js and Python. It holds no game rules, only what a signed offer or a ticket carries.

### How each function is called

No function URLs, no schedules.

![Where each procedure runs](../diagrams/action-routing.png)

| Function | Called by | Path |
|---|---|---|
| Intake | CloudFront, origin-request trigger on the `TakeAction` behavior | CloudFront event |
| Relay | Its Region's queue | SQS event source mapping |
| Command handler | Relays only | SDK `Invoke`, request-response, on the alias `command:live`. Not reachable from the public API. |
| View handler | CloudFront → Seoul HTTP API | API Gateway route for `GetGameView` and `GetOrderStatus` |
| Signaling | CloudFront → Seoul HTTP API | API Gateway route for `ExchangeSignals` |

### Components

| Component | Runs | Does | Must not |
|---|---|---|---|
| CloudFront | Global | TLS, path routing, `CachingDisabled`, triggers Lambda@Edge | Cache any RPC |
| Intake | Edge | Verify, compute the pending change, send the order, then open a ticket and sign the receipt | Read or write the database; hold game rules; wait on Seoul |
| Relay queue | Each Region with players | Hold orders until applied | Be read by anything but its relay |
| Relay | Each Region with players | Forward each order to the command handler; return it to the queue on failure | Change an order |
| Command handler | Seoul | Apply orders by the dual-submit rules; deduplicate; transact; send pushes (Web Push, APNs, FCM) after commit | Accept calls from the public API |
| View handler | Seoul | Game views, order status, ticket issue | |
| Signaling | Seoul | Pairing and signals ([MD-0007](0007-two-device-sync.md)) | Touch game tables |
| Keys | Edge and Seoul | Separate keys for snapshots, receipts and tickets | Share one key across purposes |

### At the edge

| Topic | Decision |
|---|---|
| Trigger | Origin request, with the request body included (1 MB limit). The function generates the response. |
| Deployment | One function, authored in `us-east-1`, published as a numbered version. CloudFront replicates it; a new version can take up to 15 minutes to reach every location. |
| Its Region | Read from `AWS_REGION`, a reserved variable Lambda@Edge does provide. It names the Region where the function is running. |
| No other environment variables | Lambda@Edge does not support them. Queue URLs per Region are built into the bundle. |
| Verifying | Snapshots and offers are verified with Seoul's public key, bundled in the code. |
| Authorising the order | IAM: the edge role may send to the relay queues and nothing else. The order itself needs no signature. |
| Secrets | Two: the ticket key and the receipt key, which the command handler also holds. Both live in Secrets Manager in Seoul, replicated to every Region with a relay. Intake reads its own Region's replica at cold start and keeps the keys in memory. |
| Key rotation | Every 30 days, each key with a key ID. The old ticket key is kept until its tickets expire (10 minutes); the old receipt key for 14 days, the queue's retention. |
| Limits | 30 seconds, x86 only, no VPC, no layers, and only the latest Node.js runtimes. |
| Logs | Written to CloudWatch in the Region where each execution ran, so they are spread across Regions. |
| Monorepo | `backend-ts/lambda-edge` is the package; today it only adds a greeting header. |

### In Seoul

| Topic | Decision |
|---|---|
| Public routes | One HTTP API, as v1 has. Keep `/rpc` in the route paths so the Connect router sees the path the client sent. |
| Origin request policy | `AllViewerExceptHostHeader`, so API Gateway receives its own host name. |
| Methods and CORS | CloudFront's only method set with `POST` is the full set. The HTTP API answers preflight itself and allows the authorization, content type and Connect headers. |
| Viewer certificate | ACM in `us-east-1`, as CloudFront requires. |
| Direct calls to the HTTP API | Rejected unless authenticated, like any other request. |

### The handoff

How an order travels from Intake to Seoul.

| Piece | Decision |
|---|---|
| Sender | Intake creates one SQS client for its own Region outside the handler and reuses its connection. A Region with no relay sends to the nearest one; failing that, to Seoul's. |
| Message | One JSON envelope: version, request ID, player, the signed offer or the ticket, inputs, the receipts it names, base revision, Intake time, and a deadline for choices. |
| Queue | SQS standard. Retention 14 days, server-side encryption, visibility timeout longer than the relay's own timeout. |
| Relay | Event source mapping with small batches and partial-batch failure reporting. Calls the command handler by request-response `Invoke` on its alias. A failed order goes back to the queue alone. |
| Order of delivery | None assumed. SQS standard may reorder or duplicate; the rules in [MD-0006](0006-transactions-and-idempotency.md#dual-submits) give the same result in any order. |
| Duplicates | One result per request ID, and per ticket for opened tickets. |
| An order that names one not yet applied | The command handler fails it without a result; the queue tries it again. Nothing is parked. |
| Deadline | Choices only: 30 seconds from Intake time. A late choice is stored as `EXPIRED` and nothing else is written. An opened ticket has no deadline: the player has seen it, so it must commit. |
| Repeated failures | After several receives a message moves to a redrive queue, and an alarm fires. An opened ticket there must be fixed and redriven by hand. |
| Concurrency | Each relay's maximum concurrency and the command handler's reserved concurrency are capped to the database pool. |
| When sending fails | Intake returns "unavailable", opens nothing and signs nothing. The client retries with the same request ID. |
| The client's retry | Only when Intake's reply was lost or was an error. Once a receipt is held, the queue keeps the order; the client only reads status. |
| Receipts | The command handler stores each receipt with its order and verifies it with the same key as Intake. Game views return the newest receipts, so another device can open the next ticket. |
| Never trusted from the client | Balance, timestamps, dice values. |

This reverses the previous revision's "direct `Invoke`, no SQS". The cost is about $1.40 per million orders for the queue and relay, against $0.20 for a direct `Invoke`, and one queue and function per Region with players.

### S10 · When something is down

![When something is down](../diagrams/ux-failures.png)

| Step | What happens |
|---|---|
| 1–2 | Intake is unreachable: no reply, nothing opened. The button offers "Retry roll". |
| 3–4 | The retry carries the same request ID and ticket: queued, opened, receipt 44. |
| 5 | Seoul is down: the relay's `Invoke` fails and the message returns to the queue. |
| 6–7 | Ticket 45, a fire, still opens at the edge with receipt 44. |
| 8–9 | Ticket 46 lands on B15 with no effect inside, so the chain is over. The toll card waits and the button shows "Catching up…". |
| 10–11 | Seoul returns. Orders 44–46 drain in any order and are committed by roll number. |
| 12–13 | `GetOrderStatus` returns `COMMITTED`, the land's offer and a new chain. |
| Band D | A slow relay: commits arrive late, but the results were already on screen. |

### Deliberately not built

Each of these was in an earlier draft or study. None is needed at this game's size: six lands and three pools are all the shared state there is.

| Not built | What it was for | What does the job |
|---|---|---|
| A sweep on a schedule | Settling land draws nobody read | The command handler and the view handler each begin by settling whatever draw is due ([MD-0004](0004-land-draw.md)). A draw stays unsettled only while neither is called by anyone. |
| A dead-letter consumer | Rerunning orders automatically | A redrive queue, an alarm and a person. Repeated failure means a bug, not bad luck. |
| An outbox | Guaranteeing a push is sent after a commit | The activity row committed with the change is the record ([MD-0008](0008-activity-feed-and-push.md)). The push is a best-effort hint; Web Push itself guarantees no delivery. |
| A place to park early orders | Orders that arrive before the one they name | The queue's own retry. |
| A waiting window before commits | Letting a late order land first | Rules over the set of orders, and a replay when one arrives late ([MD-0006](0006-transactions-and-idempotency.md#dual-submits)). |
| A cleanup job | Old presence, pairing and signaling rows, stored results | Every such row has an expiry. Reads ignore expired rows, and a handler deletes a player's expired rows as it touches the table. |

### Database path

![Primary database connectivity](../diagrams/primary-network.png)

| Topic | Decision |
|---|---|
| Baseline (1) | Lambda-managed egress to Supabase's shared pooler in transaction mode, port 6543, TLS with certificate verification. |
| Pooler limits | No prepared statements, no session state. Every lock lives inside its transaction. |
| Connections | One per function instance, concurrency capped to the pool. |
| Credentials | Only on the command handler, view handler and signaling. Never at the edge. |
| Fixed-IP option (2) | Only if the database needs an IP allowlist: two Availability Zones, private subnets, a NAT gateway and Elastic IP in each. |

### Measure before relying on the edge

| Metric | Why |
|---|---|
| tap → result on screen, tap → committed; p50, p95, p99 per player geography | The case for the edge rests on these. |
| Edge cold starts, `SendMessage` time at the edge, age of the oldest message per relay queue, database time | To know which part to fix. |
| Replays and voids per player, redriven messages, function errors | Health of the handoff and the dual-submit rules. These carry the alarms. |
| Status checks per order, presence calls per device-hour | Cost of polling. |

No production traffic has been measured. The queries prepared for v1's log group were never run.

### Before acceptance

AWS's documentation does not state three things this design relies on. A spike measures them, and this proposal stays a draft until each passes.

| Check | Pass mark |
|---|---|
| `SendMessage` from Lambda@Edge to the relay queue in its own Region, for the Regions our players reach | p95 ≤ 30 ms |
| Reading both keys from the in-Region Secrets Manager replica at an edge cold start | p95 ≤ 150 ms |
| Relay delay, from `SendMessage` to the command handler starting | p99 ≤ 1 s |

If a check fails, the fallback is the one already named under Alternatives: Intake as an Event Function in the Regions with players. If relay delay p95 exceeds 1.5 s, the land draw window in [MD-0004](0004-land-draw.md) is revisited.

## V1 behaviour affected

| MD-0001 row | Effect |
|---|---|
| [D42](0001-v1-rule-parity.md#d42), [D43](0001-v1-rule-parity.md#d43), [D44](0001-v1-rule-parity.md#d44) | Fixed in [MD-0006](0006-transactions-and-idempotency.md); the handoff relies on it. |
| [C5](0001-v1-rule-parity.md#c5) | Changed: a roll's own-state effect arrives in the reply to the tap, from its ticket. A result that needs shared state arrives in a later order status or game view. |

## Alternatives considered

Compute classes and handoff, from AWS documentation read in November 2026:

| Alternative | Why not |
|---|---|
| Intake calls `Invoke` with `InvocationType=Event` and waits for `202` | The previous revision. Every reply waits one round trip to Seoul, and AWS documents that async events may be lost, which an opened roll cannot afford. |
| Intake calls `Invoke` and does not wait | Lambda may freeze work that is still running after the handler returns. |
| An SQS FIFO queue | Strict order per player, but only within one queue: two devices in two Regions use two queues. The rules already make order irrelevant. |
| Intake as an Event Function in Regions near players | Needs an HTTP API, a custom domain and a latency record per Region. Kept as the fallback if Lambda@Edge fails a check under [Before acceptance](#before-acceptance). |
| CloudFront Functions for Intake | No access to the request body; no decryption or asymmetric verification. |
| Function URLs | Not used. Functions are reached by SDK `Invoke`, an event source or API Gateway. |
| Lambda Web Functions, Lambda MicroVMs | Not needed, or replaceable with the stack above. |
| Lambda Managed Instances | Minimum 2 GB and three instances by default; built for steady load, not a game with bursts and idle hours. |
| A sweep, a per-sale timer (delayed SQS message, durable function), or the first entry's invocation waiting two seconds to settle | Each settles a draw nobody is reading sooner. Settling first in every transaction makes the delay invisible to anyone who is there. |

Architecture, studied in September 2026 with modelled costs, not measured traffic:

| Alternative | Why not |
|---|---|
| Keep one Seoul API, add an async worker | Cheapest (about $2 a month at 1M actions), but distant players still wait the full round trip. It remains the fallback. |
| Stateless Regions, commands sent straight to Seoul | The earlier recommendation. It avoids the extra billed invocation that Intake adds. This proposal still has to show that Intake's early answer is worth that cost. |
| Move to DynamoDB | Consistency of shared land and cash was "the principal blocker"; the database bill is already zero. |
| Writes in every Region (Global Tables) | Last-writer-wins breaks land ownership and balances. |
| Regional snapshot fan-out through S3 and SQS | Cost grows with Region count: about $26 a month at three Regions to $305 at 34, per 1M actions. |
| Durable Objects, one per room | Splits the single shared board into separate economies. |
| The whole server on Lambda@Edge | A poor fit for a service that needs PostgreSQL connections. |

## Revisions

- 2026-11-29: The edge no longer waits for Seoul. Intake sends each order to an SQS queue in its own Region, and a relay forwards it; this reverses "direct `Invoke`, no SQS". Reveal is folded into Intake ([MD-0005](0005-roll-runs-and-regional-reveal.md)). The receipt stays signed: it chains tickets.
- 2026-11-29: Open questions answered: choices expire after 30 s; keys live in Secrets Manager with in-Region replicas and 30-day rotation; the spike checks became the acceptance gate above. The command handler also sends APNs and FCM pushes.

## References

- Lambda classes: [What is AWS Lambda?](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html), [Event Functions](https://docs.aws.amazon.com/lambda/latest/dg/lambda-functions-chapter.html), [runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html), [Rust](https://docs.aws.amazon.com/lambda/latest/dg/lambda-rust.html), [Managed Instances](https://docs.aws.amazon.com/lambda/latest/dg/lambda-managed-instances.html), [durable functions](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html)
- Edge: [Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-the-edge.html), [restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-edge-function-restrictions.html), [generating responses](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-generating-http-responses.html), [CloudFront Functions and Lambda@Edge compared](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html), [CloudFront Functions restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-function-restrictions.html), [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/)
- CloudFront: [managed cache policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-cache-policies.html), [origin request policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html), [certificate requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html)
- Handoff: [asynchronous invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async.html), [`Invoke`](https://docs.aws.amazon.com/lambda/latest/api/API_Invoke.html), [retries and event age](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html), [event invoke configuration](https://docs.aws.amazon.com/lambda/latest/api/API_PutFunctionEventInvokeConfig.html), [failure destinations](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html), [metrics](https://docs.aws.amazon.com/lambda/latest/dg/monitoring-metrics-types.html), [Secrets Manager from Lambda@Edge](https://aws.amazon.com/blogs/networking-and-content-delivery/securing-and-accessing-secrets-from-lambdaedge-using-aws-secrets-manager/)
- Relay: [SQS standard queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html), [Lambda with SQS](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html), [Lambda environment variables](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars.html), [execution environment lifecycle](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html), [Lambda@Edge logs](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-logs.html)
- Not built: [transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html), [Web Push, RFC 8030](https://www.rfc-editor.org/rfc/rfc8030.html), [SQS pricing](https://aws.amazon.com/sqs/pricing/), [SQS delay queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html)
- Database: [Lambda VPC internet access](https://docs.aws.amazon.com/lambda/latest/dg/configuration-vpc-internet.html), [Supabase connection modes](https://supabase.com/docs/guides/database/connecting-to-postgres)
- V1 at `b7f7d23`: `apps/server/serverless.yml`, `apps/server/src/app.module.ts`, `.github/workflows/prod-server-deploy.yml`
- Option studies: [`reference/option-studies/`](../reference/option-studies/)
