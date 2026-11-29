# Mini Dice: global execution with one authoritative database

Proposed architecture, 13 September 2026. This is a design specification; no infrastructure or application code has been changed.

Use one global CloudFront distribution, three regional HTTP API deployments, and one authoritative PostgreSQL database. Interactive economic commands go to the primary region. Stateless requests run in a selected region. Lambda@Edge reveals outcomes only for a segment whose economic effects have already been committed.

**Region assumption:** the diagrams place the primary AWS services in Seoul (`ap-northeast-2`). The actual Supabase project region has not been verified. Confirm it before implementation and colocate the primary Lambdas with that database. Supabase is an external managed service, not a database in your AWS account or VPC.

## 1. Deployment boundaries and resource types

Solid arrows below carry runtime requests or data. Dotted arrows marked P are deployment/configuration relationships. K is a runtime key-retrieval path that is needed when an execution environment lacks a usable cached key. D0 is DNS resolution, not an HTTP proxy hop. Responses follow the request path in reverse unless shown otherwise.

```mermaid
flowchart TB
    U["Browser worldwide<br/>Untrusted local state and encrypted tickets"]

    subgraph GLOBAL["GLOBAL — AWS-managed delivery and edge execution"]
        DNS["Route 53<br/>Hosted zone + A/AAAA alias records"]
        CF["CloudFront Distribution<br/>api.example.com — illustrative hostname"]
        ROUTE["CloudFront Function<br/>viewer-request; stateless routes only"]
        EDGE["Lambda@Edge execution replicas<br/>origin-request; ticket reveal only"]
    end

    subgraph KR["ap-northeast-2 — SEOUL / PRIMARY AWS REGION"]
        APIKR["API Gateway HTTP API<br/>Regional HTTPS endpoint"]
        BOOT["Lambda: SessionBootstrap<br/>Authoritative reconnect read"]
        CMD["Lambda: GameCommand<br/>Validate, transact, issue tickets"]
        SKR["Lambda: Stateless<br/>Pure regional operations"]
        WORK["Lambda: ProjectionWorker<br/>Apply derived updates from outbox"]
        TIMER["EventBridge Scheduler<br/>Recovery schedule: every minute"]
        KEYS["Secrets Manager secret<br/>Ticket decryption keyring"]
    end

    subgraph US["us-east-1 — N. VIRGINIA / REGIONAL COMPUTE + EDGE PUBLISHING"]
        APIUS["API Gateway HTTP API<br/>Regional HTTPS endpoint"]
        SUS["Lambda: Stateless"]
        VERSION["Lambda function + numbered version<br/>Source deployment for Lambda@Edge"]
        CERT["ACM certificate<br/>CloudFront viewer TLS"]
    end

    subgraph EU["eu-central-1 — FRANKFURT / REGIONAL COMPUTE"]
        APIEU["API Gateway HTTP API<br/>Regional HTTPS endpoint"]
        SEU["Lambda: Stateless"]
    end

    subgraph SUPA["SUPABASE MANAGED PROJECT — separate account/service boundary; region unverified"]
        DB[("PostgreSQL<br/>Core state + accepted events + outbox<br/>Committed segments + derived views")]
    end

    U -. "D0: resolve hostname" .-> DNS
    DNS -. "D0: alias resolves to CloudFront" .-> CF
    U -->|"1: HTTPS"| CF
    CF -->|"A2: bootstrap or economic command; HTTPS"| APIKR
    APIKR -->|"A3: managed Lambda integration"| BOOT
    APIKR -->|"A3: managed Lambda integration"| CMD
    BOOT -->|"A4: PostgreSQL over TLS"| DB
    CMD -->|"A4: atomic PostgreSQL transaction over TLS"| DB
    CMD -->|"C1: Lambda Invoke API; InvocationType=Event"| WORK
    TIMER -->|"C2: scheduled recovery invocation"| WORK
    WORK -->|"C3: claim outbox and update projections; TLS"| DB
    CMD -->|"K: HTTPS GetSecretValue; cache locally"| KEYS
    CF -->|"B2: origin-request event + body"| EDGE
    EDGE -->|"B4: generated JSON response; no API origin call"| CF
    EDGE -. "K: HTTPS GetSecretValue on missing or expired cached key" .-> KEYS
    CF -->|"S2: viewer-request event"| ROUTE
    ROUTE -->|"S3: selected origin only; HTTPS via CloudFront"| APIKR
    ROUTE -->|"S3: selected origin only; HTTPS via CloudFront"| APIUS
    ROUTE -->|"S3: selected origin only; HTTPS via CloudFront"| APIEU
    APIKR -->|"S4: Lambda integration"| SKR
    APIUS -->|"S4: Lambda integration"| SUS
    APIEU -->|"S4: Lambda integration"| SEU
    VERSION -. "P1: AWS distributes execution replicas" .-> EDGE
    CERT -. "P2: certificate association" .-> CF
```

The routing function returns an origin selection to CloudFront; it does not itself open an HTTPS connection to API Gateway. Select exactly one regional origin per stateless request. Route 53 resolves the public hostname to CloudFront; it does not select the database region.

Lambda@Edge's **source function and published numbered version must be in `us-east-1`**; its execution replicas run across AWS's edge infrastructure. The CloudFront viewer certificate must also be requested/imported in `us-east-1`. [Lambda@Edge deployment restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-edge-function-restrictions.html), [CloudFront certificate requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html).

### Resource manifest

Logical names are proposed names, not existing deployed resources.

| Logical resource | Exact resource type | Placement | Purpose |
|---|---|---|---|
| `ApiDnsZone` | `AWS::Route53::HostedZone` | Global | Reuse the existing public zone where possible. |
| `ApiAliasA`, `ApiAliasAAAA` | `AWS::Route53::RecordSet` | Global | Alias the public API hostname to CloudFront. |
| `GlobalApi` | `AWS::CloudFront::Distribution` | Global | TLS termination, path behaviors and origin connections. |
| `RegionalRouter` | `AWS::CloudFront::Function` | Global; runtime 2.0 | Select the stateless API origin. |
| `ViewerCertificate` | `AWS::CertificateManager::Certificate` | `us-east-1` | Viewer-facing CloudFront certificate. |
| `RevealFunction`, `RevealVersion` | `AWS::Lambda::Function`, `AWS::Lambda::Version` | Publish in `us-east-1`; execute globally | Validate and decrypt committed segment tickets. |
| `RegionalApi` × 3 | `AWS::ApiGatewayV2::Api` with `ProtocolType: HTTP` | Seoul, Virginia, Frankfurt | Regional API endpoints. |
| API routes, integrations and stage | `AWS::ApiGatewayV2::Route`, `AWS::ApiGatewayV2::Integration`, `AWS::ApiGatewayV2::Stage` | Each API region | Route to Lambdas through managed integrations. |
| `Stateless` × 3 | `AWS::Lambda::Function` | Each API region | Operations needing no current authoritative state. |
| `SessionBootstrap`, `GameCommand`, `ProjectionWorker` | `AWS::Lambda::Function` | Primary region | Read authoritative state, commit commands, build derived views. |
| `ProjectionRecovery` | `AWS::Scheduler::Schedule` | Primary region | Invoke the same worker to recover unfinished outbox rows. |
| `TicketKeyring` | `AWS::SecretsManager::Secret` | Primary region | Ticket encryption keys indexed by `kid`. |
| Function and scheduler roles | `AWS::IAM::Role` | IAM scope | Least-privilege execution permissions. |
| API invoke permissions | `AWS::Lambda::Permission` | Each API region | Allow the intended API integrations to invoke their functions. |
| Worker async configuration | `AWS::Lambda::EventInvokeConfig` | Primary region | Set retry and event-age behavior; outbox remains the recovery record. |
| Function logs | `AWS::Logs::LogGroup` | Execution regions | Retained operational logs; exclude tokens and keys. |
| Existing PostgreSQL project | Supabase-managed PostgreSQL; no AWS resource in your account | Actual project region to be confirmed | Authoritative game data. |

Existing authentication credentials and the database connection secret remain primary-only. The edge function receives no database credentials. A dedicated, short-lived reveal grant can use a primary signing key with its public verification key bundled at the edge; keep the signing key separate from the ticket decryption keyring.

## 2. CloudFront behaviors and networking configuration

| Path / method | Viewer-request function | Origin-request function | Destination | Caching |
|---|---|---|---|---|
| `POST /api/session/bootstrap` | None | None | Primary API → `SessionBootstrap` | Disabled |
| `POST /api/commands/*` | None | None | Primary API → `GameCommand` | Disabled |
| `POST /api/segments/commit` | None | None | Primary API → `GameCommand` | Disabled |
| `POST /api/segments/reveal` | None | `RevealVersion`, Include Body enabled | Generated response at edge; configure a real primary API origin | Disabled |
| `/api/stateless/*` | `RegionalRouter` | None | One regional API → `Stateless` | Disabled initially; cache only genuinely public deterministic responses separately |

Place the specific reveal and stateless behaviors before any broad `/api/*` behavior. The selected behavior determines the edge association; a URI rewrite is not a substitute for choosing the correct behavior.

Use HTTPS on both viewer and origin connections. Configure origins with their regional `execute-api` hostnames and a `$default` stage, avoiding extra regional custom domains. Use the managed `CachingDisabled` cache policy and `AllViewerExceptHostHeader` origin request policy for private API behaviors. The latter forwards the viewer's authentication information while allowing API Gateway to receive its own origin host. Responses also send `Cache-Control: private, no-store`. Permit the required HTTP methods and reject unsupported methods in the handler. [AWS origin request policies](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/using-managed-origin-request-policies.html).

For stateless routing, configure the required CloudFront location header policy and use a coarse country-to-origin mapping, with a default origin if the header is absent. Use runtime 2.0's `selectRequestOriginById` and allow only configured origin IDs. Country proximity is a routing heuristic, not a guarantee of the lowest measured latency. AWS provides a viewer-request country-routing example. [Origin selection API](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/helper-functions-origin-modification.html), [AWS country-routing example](https://github.com/aws-samples/amazon-cloudfront-functions/blob/main/select-origin-based-on-country/README.md).

Run the regional Lambdas outside a customer VPC for this initial design, using the Supabase-provided TLS endpoint/pooler. Configure a bounded connection pool and Lambda concurrency to protect the database. This design does not introduce a NAT gateway, VPC peering, an ALB or regional database replicas.

Application authentication is checked by the primary and regional handlers. CloudFront routing is not authorization, and an API Gateway origin hostname remains publicly reachable unless separately restricted. Enforce command authentication, authorization and idempotency at the handler even for direct-origin requests. If the web app and API have different origins, include their CORS/preflight behavior in latency measurements; edge placement does not remove browser preflight rules.

## 3. Sequence A — interactive action or segment commit

```mermaid
sequenceDiagram
    box Worldwide client
        participant B as Browser
    end
    box Global AWS delivery
        participant C as CloudFront
    end
    box ap-northeast-2 primary AWS region
        participant A as HTTP API
        participant G as GameCommand Lambda
        participant W as ProjectionWorker Lambda
    end
    box Supabase project - separate managed boundary
        participant D as PostgreSQL
    end
    B->>C: A1 HTTPS POST: auth, actionId, inputs, expected versions
    C->>A: A2 HTTPS to primary regional origin
    A->>G: A3 Synchronous Lambda integration
    G->>D: A4 BEGIN; lock and validate; write core state, event, outbox
    D-->>G: A5 COMMIT succeeds
    G->>W: A6 Invoke API with InvocationType=Event and eventId
    Note over G,W: Await queue acceptance only, not worker completion; outbox covers failed dispatch
    G-->>A: A7 Committed result, versions and optional segment tickets
    A-->>C: A8 HTTP response
    C-->>B: A9 Committed result; browser reconciles its optimistic UI
    W->>D: A10 Claim outbox; apply derived updates idempotently
    Note over W,D: Worker can start before or after the browser receives A9
```

For an ordinary action, send one command containing every required input. The primary returns one combined payload with the dice result, player changes, affected land changes and presentation events. The browser may start the rolling animation immediately, but it uses the committed response for the final result.

Inside A4:

1. Authenticate the caller and authorize access to the action identity. Look up an already accepted action before checking mutable cooldown or version state. An identical retry with the same input hash returns its recorded result; a different payload reusing that identity is rejected.
2. For a new command, claim the action/ticket identity with database uniqueness constraints and validate ownership, cooldown, input range, account/world versions and scope. Resolve a concurrent duplicate by replaying its committed result after it becomes available.
3. Compute the server-controlled random outcome. Update cash, stock, land ownership and both sides of any transfer in one transaction, locking affected rows in a consistent order.
4. Write the immutable accepted result and outbox record in that transaction. Increment account versions for all affected users and versions for changed shared resources.
5. Reveal the accepted result only after commit. If the response is lost, the client retries the same action ID; it does not request another random outcome.

PostgreSQL row locking and uniqueness constraints provide the atomic acceptance boundary. [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html).

**Eligible segments:** `/api/segments/commit` may commit several steps together only when all choices and economically relevant dependencies for those steps are already fixed. It stores their exact accepted outcomes, then returns authenticated encrypted tickets. Bind each ticket to the player, segment, step sequence, rules version, committed event identity, expiry and key ID. Use a standard authenticated-encryption implementation with correctly generated nonces, not custom cryptography.

The existing normal board has shared land effects, stock changes and a two-second toss cooldown. It cannot automatically become a 100-turn precommitted segment while preserving those rules. Enable segments for an explicitly eligible isolated/autoplay mode, or return the ordinary committed result when no useful segment exists. Committing a whole segment means the database reaches its final committed state before the browser finishes playing its animations; that is a deliberate product behavior.

## 4. Sequence B — local reveal of an already committed step

```mermaid
sequenceDiagram
    box Worldwide client
        participant B as Browser
    end
    box AWS global edge execution
        participant C as CloudFront
        participant E as Lambda@Edge origin-request
    end
    box ap-northeast-2 key service
        participant K as Secrets Manager
    end
    B->>C: B1 HTTPS POST: encrypted ticket, step, scoped reveal grant
    Note over C: Resolve configured origin DNS; private response caching disabled
    C->>E: B2 Request event with base64-encoded body
    E->>E: Verify grant, size, player/segment binding and expiry
    opt Usable decryption key absent from execution environment
        E->>K: K1 HTTPS GetSecretValue using execution-role credentials
        K-->>E: K2 Ticket keyring; cache in execution memory
    end
    E->>E: B3 Authenticated decryption and ticket validation
    E-->>C: B4 Generated JSON: accepted step and committed event identity
    C-->>B: B5 HTTPS response; animate recorded step
    Note over B,E: No primary API call, database write or worker invocation on this reveal path
```

Lambda@Edge may generate a response in an origin-request trigger without forwarding the request to the API origin. Use **Include Body**, reject truncated bodies, and impose a small application limit such as 16 KiB. The AWS origin-request body exposure limit and generated-response limit are each 1 MB. CloudFront still performs DNS resolution of the configured origin before invoking this trigger, so use a real resolvable origin. [Generated responses](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-generating-http-responses.html), [Lambda@Edge restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-edge-function-restrictions.html).

The edge function can reveal an existing committed outcome again. That does not spend money again because it performs no economic mutation. It must not provide a general decrypt/preview API for uncommitted future choices. Nor can stateless ticket chaining enforce strict one-at-a-time reveals against a client sending parallel requests. Any timing, cancellation or future-input rule that depends on which outcome has been seen needs authoritative coordination or a segment design that removes that dependency.

Load keys through the AWS SDK under a role scoped to the one ticket secret. Cache them in execution memory to reduce repeated network calls, keep old decryption keys until their tickets expire, and refresh on a bounded policy. A new edge execution environment can incur a call back to the primary region. Lambda@Edge does not support custom environment variables; the nonsecret secret ARN and region can be build constants. Never place encryption keys in client code. [Secrets Manager JavaScript retrieval](https://docs.aws.amazon.com/secretsmanager/latest/userguide/retrieving-secrets-javascript.html), [SDK caching guidance](https://docs.aws.amazon.com/AWSJavaScriptSDK/v3/latest/Package/-aws-sdk-client-secrets-manager/Class/GetSecretValueCommand/).

If edge reveal is unavailable, the browser can call the primary resume endpoint for the recorded accepted result. This is an explicit recovery request using the existing segment identity; it does not reroll. A thrown edge-function error is not an automatic fallback implementation.

## 5. Sequence C — durable derived updates without SQS

The outbox is a PostgreSQL table, not a separate queue service. Core economic correctness has already been established in A4–A5.

1. The committing transaction inserts an outbox row with the accepted event ID.
2. After commit, `GameCommand` calls the Lambda Invoke API with `InvocationType: Event`. It awaits dispatch acceptance, then returns the game result. The HTTP handler does not depend on its own process continuing after the response.
3. `ProjectionWorker` claims pending rows with a lease, reads accepted events, and updates derived views: activity feeds, leaderboard projections and historical summaries. Claiming work must respect each affected aggregate's event order; a projection cannot advance across a missing preceding event.
4. The worker writes the projection version and completion marker atomically. Duplicate invocations become harmless. Expired claims can be retried.
5. A once-per-minute EventBridge Scheduler schedule invokes the same worker to find outstanding or expired work. This covers a commit followed by a failed dispatch, exhausted Lambda retries, or a worker crash. Track outbox age and retry count so persistent failures remain visible.

Lambda async invocation acknowledges queue acceptance, can retry and can deliver duplicates. It does not supply the game's atomic transaction or ordering. Scheduler has minute-scale scheduling precision, so recovery is eventual rather than an exact one-minute deadline. [Async invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async.html), [Retries and duplicate delivery](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html), [Scheduler timing](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html).

## 6. Reconnect while projections are behind

`POST /api/session/bootstrap` takes the A1–A3 route to `SessionBootstrap`. Using a consistent database read, it returns:

- The current authoritative core account state and its `committedVersion`.
- The derived display snapshot with its separate `snapshotVersion`.
- Accepted events after `snapshotVersion` through the captured committed version, when needed to reconcile that display snapshot. Merge/rebuild server-side if the tail would be too large.
- Existing committed segment identities and recoverable tickets. Resuming never issues replacement random outcomes for an already accepted action.
- Relevant shared-world resource versions and the current rules version.

The browser replaces its local economic state with the authoritative core state. It applies event-tail reconciliation only to the corresponding older derived snapshot; it does not apply those economic deltas again to the current core balance. Local `revealedSequence` is playback progress, not proof that a turn has or has not been spent.

Keep account versions separate from a player's ticket sequence: another player paying a toll can change this user's account without advancing this user's dice sequence. This separation is necessary for correct cross-device and cross-player reconciliation.

## 7. What each location is allowed to decide

| Location/resource | Can decide locally | Must obtain primary acceptance |
|---|---|---|
| Browser | Animations, pending presentation, replay progress | Cash, stock, ownership, accepted random outcome |
| CloudFront Function | Normalization and stateless origin selection | Any operation needing a body, database, durable counter or new game-state acceptance |
| Lambda@Edge | Authenticate/decrypt a committed segment ticket and return recorded steps | New inputs, new spending, shared-world decisions, reservation/settlement |
| Regional stateless Lambda | Validation hints, formatting, fixed-rule calculations on supplied data | Claims that supplied data is current or economically authoritative |
| Primary command Lambda + PostgreSQL | Authoritative random results and atomic state transitions | No additional region needed for normal acceptance |
| Projection worker | Derived views of already accepted events | It cannot independently invent or re-accept an economic event |

CloudFront Functions cannot access request bodies or make general network calls, so they are a routing component here. [CloudFront Functions restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-function-restrictions.html).

## 8. Deployment package and rollout

Use one repository/IaC package with separate stacks: `global-edge` in `us-east-1`, `primary` in the database region, and reusable `regional-stateless` stacks in the selected regions. Deploy regional APIs and the primary key service first, publish the numbered edge version, then configure the distribution with those origin endpoints and edge-version ARN, and finally create/update DNS aliases.

Start with primary commands, bundled responses, optimistic animation and reconnect correctness. Add the outbox worker. Then enable encrypted ticket reveals only for a verified eligible segment mode. Add stateless regions as measured traffic justifies them; adding another such region does not add another writer or a copy of every account.

For a distant player, ordinary economic actions still include a primary-region round trip. The improvement comes from fewer sequential client requests, immediate presentation feedback, selected local stateless execution and local replay of already committed work. A primary outage blocks new economic commands; existing committed playback can continue only while tickets and required keys remain available.

Additional running components compared with the earlier basic Lambda estimate include the secret, key-retrieval requests, worker recovery invocations and retained event/outbox storage. This topology is designed to keep database replication costs absent; it is not a new zero-cost quote.
