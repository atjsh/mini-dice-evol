**Mini Dice traffic validation queries**

Select `/aws/lambda/mini-dice-api-prod-production-app` in Seoul and the same explicit 100-day date range used for your export. Paste the query bodies below into CloudWatch Logs Insights QL. These queries were prepared against the inspected source; they have not been executed against your AWS account. First inspect raw messages to confirm the deployed log format. If Lambda wraps the Nest output in an escaped JSON `message` field, extract that string with `jsonParse(@message).message` and run the same parsing against the extracted string.

**1. Check what the original filter is counting.**

```text
fields @timestamp, @logStream, @message
| filter @message like /dice-toss/
| sort @timestamp desc
| limit 50
```

Look for startup messages resembling `DiceTossController {/dice-toss}:` or `Mapped {/dice-toss, POST} route`, versus actual requests. Those two examples come from NestJS route registration and are not per-request access logs. Raw log lines may contain headers or response data; review them privately.

**2. Count logged dice requests after guards, without the >4/minute filter.**

```text
fields @timestamp, @message
| filter @message like /HttpRequestLogger/
| parse @message /"controller"\s*:\s*"(?<controller>[^\"]+)"/
| parse @message /"handler"\s*:\s*"(?<handler>[^\"]+)"/
| filter controller = "DiceTossController"
    and handler = "tossDiceAndGetWebMessageResponse"
| stats count(*) as loggedStartedRequests by datefloor(@timestamp, 1d) as day
| sort day asc
```

The interceptor writes one `HttpRequestLogger` entry before invoking the handler. It is reached after Nest guards: rejected authentication/authorization attempts that never reach it are not included. It includes handler attempts that subsequently fail. For complete incoming request counts, use API Gateway access logs/metrics with route and status, or a request-completion log that also covers guard failures.

For a precise sum across the selected range, replace the final two lines with:

```text
| stats count(*) as loggedStartedRequests
```

Do not divide by the number of dates returned. Normalize using the full elapsed query window, including dates without logged requests. If deployment or retention changed within the window, report that separately.

**3. Measure the endpoint mix.**

```text
fields @timestamp, @message
| filter @message like /HttpRequestLogger/
| parse @message /"controller"\s*:\s*"(?<controller>[^\"]+)"/
| parse @message /"handler"\s*:\s*"(?<handler>[^\"]+)"/
| filter ispresent(controller) and ispresent(handler)
| stats count(*) as loggedStartedRequests by controller, handler
| sort loggedStartedRequests desc
```

This captures the map refresh, interaction submissions, profile, leaderboard, and other routes that pass through the interceptor. It allows endpoint-specific read/write budgets instead of treating all calls as dice tosses.

**4. Measure bursts without discarding quiet minutes first.**

```text
fields @timestamp, @message
| filter @message like /HttpRequestLogger/
| parse @message /"controller"\s*:\s*"(?<controller>[^\"]+)"/
| parse @message /"handler"\s*:\s*"(?<handler>[^\"]+)"/
| filter controller = "DiceTossController"
    and handler = "tossDiceAndGetWebMessageResponse"
| stats count(*) as startedRequests by bin(1m) as minute
| stats sum(startedRequests) as totalStartedRequests,
        count(*) as nonemptyMinuteBins,
        max(startedRequests) as maximumStartedRequestsPerMinute,
        pct(startedRequests, 95) as p95AmongNonemptyMinuteBins
```

The percentile describes nonempty bins only. It is not a whole-window percentile including zero-request minutes, and per-minute counts cannot reveal subsecond concurrency peaks.

**5. Measure successful handler latency.**

```text
fields @timestamp, @message
| filter @message like /HttpResponseLogger/
| parse @message /"controller"\s*:\s*"(?<controller>[^\"]+)"/
| parse @message /"handler"\s*:\s*"(?<handler>[^\"]+)"/
| parse @message /"processTimeMS"\s*:\s*(?<processTimeMS>[0-9]+)/
| filter controller = "DiceTossController"
    and handler = "tossDiceAndGetWebMessageResponse"
| stats count(*) as loggedResponses,
        avg(processTimeMS) as meanMS,
        pct(processTimeMS, 50) as p50MS,
        pct(processTimeMS, 95) as p95MS,
        max(processTimeMS) as maxMS
  by datefloor(@timestamp, 1d) as day
| sort day asc
```

This timer starts in the interceptor, so it excludes cold initialization and preceding JWT validation. The response log is emitted on successful handler output; it does not summarize all failed attempts or end-to-end browser latency. The captured numeric substring is intended for Logs Insights numeric aggregations; validate parsed values in a small sample first.

**6. Cross-check total Lambda activity and billed duration.**

```text
filter @type = "REPORT"
| stats count(*) as reportRecords,
        sum(@billedDuration) as totalBilledDurationMS,
        avg(@duration) as averageInvocationDurationMS,
        pct(@duration, 95) as p95InvocationDurationMS,
        max(@initDuration) as maxObservedInitDurationMS
  by bin(1d) as day
| sort day asc
```

This covers all invocations with a REPORT record in the log group, not only dice requests. For the authoritative invocation total, compare with the Lambda `Invocations` metric. For billed GB-seconds, combine duration with the configured memory for the relevant versions; the supplied aggregation does not contain memory or billed duration.

**7. Read-only Postgres checks.**

Run these in Supabase's SQL editor only when you want the corresponding measurements. No SQL below was executed during this assessment.

Check actual column types before applying the history query:

```sql
SELECT table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN ('tb_skill_log', 'tb_user_activity', 'tb_user')
ORDER BY table_name, ordinal_position;
```

Measure physical size; table estimates and full database usage may differ:

```sql
SELECT pg_database_size(current_database()) AS database_bytes,
       pg_size_pretty(pg_database_size(current_database())) AS database_size;

SELECT c.relname AS table_name,
       c.reltuples::bigint AS estimated_rows,
       pg_relation_size(c.oid) AS heap_bytes,
       pg_total_relation_size(c.oid) AS total_relation_bytes
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind = 'r'
ORDER BY total_relation_bytes DESC;
```

Cross-check persisted gameplay events, assuming the actual schema contains the JSON/JSONB and timestamp columns shown in source:

```sql
SELECT date_trunc('day', "createdAt") AS day,
       count(*) FILTER (
         WHERE "userActivity" ->> 'type' = 'dice'
       ) AS persisted_dice_events,
       count(*) FILTER (
         WHERE "userActivity" ->> 'type' = 'interaction'
       ) AS persisted_interaction_events,
       count(*) FILTER (
         WHERE "userActivity" ->> 'type' = 'gameStart'
       ) AS persisted_game_start_events
FROM public.tb_skill_log
WHERE "createdAt" >= CURRENT_TIMESTAMP - INTERVAL '100 days'
GROUP BY 1
ORDER BY 1;
```

Match the SQL and CloudWatch start/end instants and timezone when comparing results. `createdAt` timezone interpretation depends on the deployed column type and session settings. This query counts persisted logs, not rejected requests; a failure after insertion can leave a log despite an unsuccessful response. Initial tosses create `gameStart` records. Imports, deletions, and retry duplicates also affect interpretation. This scan is read-only but can consume database resources, so use an appropriate window.

For future measurement, emit one structured completion record with request ID, normalized route, method, status, duration, and—after a DynamoDB pilot—consumed capacity. Do not log bearer tokens, cookies, or full response bodies to obtain those counts.

References: [CloudWatch parsing](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_QuerySyntax-Parse.html), [aggregations](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_QuerySyntax-Stats.html), [date and JSON functions](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_QuerySyntax-operations-functions.html).
