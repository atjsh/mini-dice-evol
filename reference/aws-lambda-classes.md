# AWS compute classes

Research behind the class assignments in [MD-0003](../proposals/0003-regions-and-async-handoff.md#compute-classes). Read from AWS documentation on 2026-11-29. "Not stated" means no page read said it; "derived" means inferred from what the pages do say.

## What AWS calls things now

The Lambda guide says "Lambda provides three compute primitives": **Event Functions**, **Web Functions** and **MicroVMs** ([welcome](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html)). The classic kind is the first: the chapter is titled "AWS Lambda Event Functions (formerly Lambda functions)". The rename changed labels only; the API, CLI, SDKs and `AWS::Lambda::Function` still say "function" ([Event Functions](https://docs.aws.amazon.com/lambda/latest/dg/lambda-functions-chapter.html)).

**Lambda@Edge** and **CloudFront Functions** are documented under CloudFront. Lambda@Edge is "an extension of AWS Lambda". Durable functions and Managed Instances are variants of Event Functions.

## Classes in play

| | CloudFront Functions | Lambda@Edge | Event Function, Node.js | Event Function, Rust |
|---|---|---|---|---|
| Language | JavaScript only | Latest Node.js and Python only | `nodejs24.x`, `nodejs26.x` | Rust on `provided.al2023`, GA since 2025-11-14 |
| Runs | Edge locations | AWS locations near the viewer; authored in `us-east-1` | One Region | One Region |
| Triggered by | Viewer request, viewer response | Viewer and origin request and response | `Invoke`, event sources, schedules, API Gateway | Same |
| Reads a POST body | No | 40 KB on viewer request, 1 MB on origin request | Yes | Yes |
| Crypto | Hash and HMAC (`md5`, `sha1`, `sha256`). No decryption, no asymmetric verification. | Full Node.js | Full | Full |
| Outbound | One call per invocation, to an origin on the same distribution, 1 s, 10 KB (since 2026-11-18) | "Any destination" | AWS SDK, internet, VPC | Same |
| Environment variables | No | No | Yes, 4 KB | Yes |
| VPC, layers, containers, arm64 | No | None of them; x86 only | All | All |
| Async invoke target | No | No dead-letter queue; not stated otherwise | Yes | Yes (derived: no page restricts it by runtime) |
| Max time | Sub-millisecond | 30 s | 30 min | 30 min |
| Smallest footprint | 2 MB memory, 10 KB code | 128 MB | 128 MB, scales to zero | Same |
| Price, us-east-1 | $0.10 per 1M | $0.60 per 1M + $0.00005001 per GB-second, no free tier | $0.20 per 1M + $0.0000166667 per GB-second; arm64 about 20% lower (derived) | Same |
| Cold-start aids | n/a | No provisioned concurrency | Provisioned concurrency. No SnapStart. | Same |
| Deployment | Published in CloudFront | Numbered version, replicated, up to 15 min | Per Region | Per Region |

Other facts that shaped the assignment:

- A CloudFront Function can generate a response and can choose the origin per request (`cf.updateRequestOrigin`, `cf.selectRequestOriginById`). No latency-based choice is documented.
- CloudFront Functions and Lambda@Edge cannot both sit on viewer events of one cache behavior.
- Lambda@Edge can generate the whole response from a viewer-request or origin-request trigger: 40 KB or 1 MB at most.
- Lambda@Edge's role must trust both `lambda.amazonaws.com` and `edgelambda.amazonaws.com`.
- Async invocation: retries 0–2, maximum event age 60–21,600 s, payload 1 MB. On-failure destinations include a standard SQS queue.
- EventBridge Scheduler's shortest interval is one minute.

## Async invocation

How `Invoke` with `InvocationType=Event` behaves, which the previous revision of MD-0003's handoff was built on. The relay now calls the command handler request-response.

| Fact | Detail |
|---|---|
| Reply | `202` with no body once Lambda has queued the event. The call itself can fail with `TooManyRequestsException`, `RequestTooLargeException`, `ResourceNotFoundException` or `ServiceException`. |
| Payload | JSON only; binary goes in as base64. 1 MB limit. Up to 256 KB is one billed request. |
| Function-error retries | `MaximumRetryAttempts` 0–2, default 2, after 1 minute and then 2 minutes. |
| Throttles and system errors | Re-queued with backoff from 1 s to 5 min until `MaximumEventAgeInSeconds`, 60–21,600 s, default 6 hours. |
| Duplicates and loss | Both documented: the same event can arrive twice, and events "may be lost" if the function cannot keep up. |
| Ordering and normal delay | Not stated. `AsyncEventAge` measures the delay. |
| Reserved concurrency of 1 | An event that meets a busy instance is throttled and retried with the backoff above. |
| On-failure destination | Receives a JSON record including `requestPayload`. Standard SQS, SNS, S3, Lambda or EventBridge. Fires when retries run out or the age expires. |
| IAM | A policy on a qualified ARN (an alias) allows invoking only that ARN. |
| Rust | `lambda_runtime` gives the handler `LambdaEvent<T>`, with `T` deserialized from the JSON payload. |

For comparison, per million orders at list price with one message per batch: direct `Invoke` $0.20, SQS standard with an event source mapping $1.40, SQS FIFO $1.70. EventBridge Scheduler fires with 60-second precision and invokes Lambda asynchronously.

From Lambda@Edge, AWS blog posts show calls to S3 and DynamoDB (2019) and to Secrets Manager (2020), with the client created for an explicit Region and the result cached outside the handler. None shows `Invoke`.

## The edge's own Region, and the relay queue

| Fact | Detail |
|---|---|
| `AWS_REGION` | A reserved variable: "The AWS Region where the Lambda function is executed." Lambda@Edge supports reserved variables while refusing all others. |
| Lambda@Edge logs | Created "in the AWS Regions where the functions are invoked", under `/aws/lambda/us-east-1.<name>`. |
| Freezing | "After the invocation completes, the execution environment is frozen." Work left running after the handler returns may not finish. |
| SQS standard | At-least-once delivery, best-effort order. Retention from 1 minute to 14 days. |
| Lambda with SQS | An event source mapping polls the queue in the function's own Region; partial-batch failure reporting returns only failed messages to the queue. |
| Cost | Queue and relay about $1.40 per million orders, against $0.20 for a direct `Invoke` (see above). No fixed monthly cost. |

## Classes ruled out

| Class | Why |
|---|---|
| **Lambda Web Functions** | Owner's decision: not needed, replaceable with the stack in MD-0003. For the record: HTTP servers on a Lambda-provided endpoint, Node.js on arm64 only, no Rust. |
| **Lambda MicroVMs** | Owner's decision. Sandboxes with sessions up to 8 hours; nothing here needs one. |
| **Function URLs** | Owner's decision: functions are reached by SDK `Invoke` or API Gateway. As a CloudFront origin with origin access control they would also make every client send a SHA-256 of each POST body. |
| **Lambda Managed Instances** | Event Functions on EC2 in your VPC. Smallest function 2 GB and 1 vCPU, three instances by default, EC2 price plus 15%. AWS positions it for steady, predictable load. |
| **Durable functions** | Considered as a per-sale timer for the land draw. Waits are approximate with a one-second minimum; $8 per 1M operations; a second execution model. Available in Seoul since 2026-04-22. The Rust SDK was announced GA on 2026-11-19, but the supported-runtimes page omits `provided.al2023`. |

## Mapping to Mini Dice

| Thing | Class |
|---|---|
| V1 server | Event Function, `nodejs24.x`, behind an API Gateway HTTP API |
| Monorepo `backend-ts/lambda` | Event Function handler, payload format 2.0 |
| Monorepo `backend-ts/lambda-edge` | Lambda@Edge handler for a CloudFront request event; today a greeting demo |
| Intake | Lambda@Edge |
| Relay | SQS standard queue and an Event Function, in each Region with players |
| Command handler, view handler, signaling | Event Functions in Seoul |

## Not verified

- Lambda@Edge calling `Invoke` on a function in another Region, or a key service. The docs say "any destination" and name S3, DynamoDB and EC2 as examples.
- How secrets are meant to reach a Lambda@Edge function, and its cold-start behaviour.
- Which AWS Regions Lambda@Edge runs in. Its logs land "in the AWS Regions where the functions are invoked", and the console shows metrics per Region, but no page lists them.
- How fast `SendMessage` from Lambda@Edge to a queue in its own Region is.
- Whether AWS classifies a Lambda@Edge function as an Event Function. It is created with the same `CreateFunction` API.
- Lambda@Edge memory per trigger: the comparison page says 128 MB for viewer triggers and up to 10,240 MB for origin triggers; the quotas page says only "same as Lambda quotas".
- Seoul prices for any class, and the arm64 price table.
- CloudFront Functions' absolute time limit.
- The date of the rename and of the 30-minute limit. The document history and pricing pages were only partly readable.

## Sources

- Lambda guide: [What is AWS Lambda?](https://docs.aws.amazon.com/lambda/latest/dg/welcome.html), [Event Functions](https://docs.aws.amazon.com/lambda/latest/dg/lambda-functions-chapter.html), [runtimes](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html), [Rust](https://docs.aws.amazon.com/lambda/latest/dg/lambda-rust.html), [architectures](https://docs.aws.amazon.com/lambda/latest/dg/foundation-arch.html), [memory](https://docs.aws.amazon.com/lambda/latest/dg/configuration-memory.html), [quotas](https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html), [SnapStart](https://docs.aws.amazon.com/lambda/latest/dg/snapstart.html), [provisioned concurrency](https://docs.aws.amazon.com/lambda/latest/dg/provisioned-concurrency.html)
- Edge Region and relay: [environment variables](https://docs.aws.amazon.com/lambda/latest/dg/configuration-envvars.html), [Lambda@Edge logs](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-logs.html), [execution environment lifecycle](https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html), [SQS standard queues](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/standard-queues.html), [Lambda with SQS](https://docs.aws.amazon.com/lambda/latest/dg/with-sqs.html)
- Async: [`Invoke`](https://docs.aws.amazon.com/lambda/latest/api/API_Invoke.html), [event invoke configuration](https://docs.aws.amazon.com/lambda/latest/api/API_PutFunctionEventInvokeConfig.html), [permissions reference](https://docs.aws.amazon.com/lambda/latest/dg/lambda-api-permissions-ref.html), [Rust handler](https://docs.aws.amazon.com/lambda/latest/dg/rust-handler.html), [external data in Lambda@Edge](https://aws.amazon.com/blogs/networking-and-content-delivery/leveraging-external-data-in-lambdaedge/), [Secrets Manager from Lambda@Edge](https://aws.amazon.com/blogs/networking-and-content-delivery/securing-and-accessing-secrets-from-lambdaedge-using-aws-secrets-manager/), [SQS pricing](https://aws.amazon.com/sqs/pricing/), [asynchronous invocation](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async.html), [error handling](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html), [retaining records](https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-retain-records.html)
- Variants: [durable functions](https://docs.aws.amazon.com/lambda/latest/dg/durable-functions.html), [durable supported runtimes](https://docs.aws.amazon.com/lambda/latest/dg/durable-supported-runtimes.html), [Managed Instances](https://docs.aws.amazon.com/lambda/latest/dg/lambda-managed-instances.html), [function URLs](https://docs.aws.amazon.com/lambda/latest/dg/urls-configuration.html), [Web Functions](https://docs.aws.amazon.com/lambda/latest/dg/web-functions.html), [MicroVMs](https://docs.aws.amazon.com/lambda/latest/dg/lambda-microvms-guide.html)
- CloudFront: [Lambda@Edge](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-the-edge.html), [Lambda@Edge restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-at-edge-function-restrictions.html), [generating responses](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-generating-http-responses.html), [CloudFront Functions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-functions.html), [runtime 2.0](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/functions-javascript-runtime-20.html), [function restrictions](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-function-restrictions.html), [network calls](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/helper-functions-network-calls.html), [origin modification](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/helper-functions-origin-modification.html), [choosing between the two](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html), [quotas](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html)
- Scheduling and pricing: [EventBridge Scheduler schedule types](https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html), [Lambda pricing](https://aws.amazon.com/lambda/pricing/), [CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/)
