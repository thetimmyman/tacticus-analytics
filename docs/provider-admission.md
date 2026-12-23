# Provider dispatch admission

Status: local integration under qualification. This does not certify complete
provider coverage, enable production enforcement or establish provider permission.

The portable client in `supabase/functions/_shared/provider-admission.ts` speaks the
existing authenticated dispatch-authority contract. It adds no queue, payload proxy
or provider retry. Existing application queues own deferral. Node's existing
`providerFetch` boundary uses this client and retains its existing async scope for
operation attribution, retry state and physical job counters.

Server-only configuration:

| Variable                     | Meaning                                                                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PROVIDER_ADMISSION_MODE`    | Absent or `off` preserves existing local controls. `enforce` requires complete configuration and operation attribution. Other values refuse provider traffic. |
| `PROVIDER_ADMISSION_ORIGIN`  | Exact HTTP(S) authority origin, without path, credentials or query.                                                                                           |
| `PROVIDER_ADMISSION_TOKEN`   | Admission-only caller credential; the authority binds its application scope.                                                                                  |
| `PROVIDER_ACCOUNT_LABEL_KEY` | Common private HMAC key, at least 32 UTF-8 bytes, shared only by enrolled runtimes.                                                                           |
| `PROVIDER_RESET_WINDOW_UTC`  | Optional. A wider daily reset pause, as `HH:MM-HH:MM` in UTC, at most 60 minutes. Ignored unless it includes all of `23:55-00:05`. Applies in every mode.     |

Never expose these values to a browser or a public build variable. The account
label key is separate from application encryption keys. Labels derive from the
actual effective API header or game account in the request path, preserve case,
and hide raw credential, account and session values. Configuration and controller
errors have a static local error message; response bodies are not logged.

Each provider send needs an application-owned purpose, trigger and timeout.
`withProviderOperation` uses the existing Node async scope and isolates concurrent
operations. Scheduled work must retain its scheduled trigger; request parameters
must not select priority. Unattributed work is refused when enforcement is on.
Recognized endpoint templates are a closed vocabulary, not proof of authorization.
The optional member endpoint, root probes and arbitrary requests are refused.
The existing anonymous `/globalConfig` fallback currently has no registered
controller template and remains an enrollment blocker pending an explicit interface
decision. HTTP admission does not admit WebSocket connections.

The authority reserves and acknowledges a single attempt UUID immediately before
one physical send. Redirects are refused. Control requests have bounded full-body
reads, no retries and no direct-provider fallback. Denials preserve the complete
positive `Retry-After` hold; callers must not convert huge holds into JavaScript
sleep timers. Local admission refusals bypass provider retry ladders and provider
circuit strikes. They must not be recorded as rejected API credentials.

## When the provider answers 429

These rules cover the documented API (`/player`, `/guild` and `/guildRaid`) and
hold whether or not admission is enforced:

- The request is not repeated in place. One job attempt sends a rate-limited
  request once, on Node and on the edge.
- The next queued attempt waits the full `Retry-After`, or 60 seconds when the
  header is missing or unusable, plus up to 30 seconds of jitter. No wait is cut
  short; the only ceiling is the 68 years a queue delay can store. The wait can
  postpone a retry but never bring one forward.
- The attempt stays spent, because a request was sent. A local admission refusal
  sent nothing, so that job gets its attempt back.
- Edge functions answer 503 with `Retry-After`. A historical backfill stops asking
  for its remaining seasons.
- A rate limit, an outage or a local refusal never marks an API key invalid.

Who remembers the wait depends on the mode:

| Mode      | Remembered by        | What it covers                                                   |
| --------- | -------------------- | ---------------------------------------------------------------- |
| `off`     | The queue row's hold | Every guild sync job for that guild. See the gaps below.         |
| `enforce` | The authority        | Every enrolled runtime using that account, from the 429 headers. |

With admission off, a guild sync job that gets a 429 saves `provider_hold_until` in
its `progress`, in the same `fail_job` call that records the failure. Before sending,
each guild sync job checks for a hold on its guild. If there is one, or the check
fails, it sends nothing. A held job is parked until the hold ends and gets its
attempt back. This covers a crash or reset, another job type, and a new job queued
after the last attempt failed.

Every later write to that job carries the hold along, so putting it back for another
reason, or a failed read, does not lose it.

What it does not cover:

- Edge functions and a user's own sync neither read nor save this hold. `enforce`
  covers them once enrolled.
- General work queue jobs wait on their own row only.
- A 429 on `/guild` alone, when the raid read next to it succeeds, is not passed on.
- Two jobs already sending when the 429 arrives both finish their requests.
- The hold belongs to the guild, so replacing the key does not clear it early.
- Failed rows are deleted after three days. A longer hold survives only if another
  job for the guild was parked in that time.

## The daily reset pause

The game resets every day at 00:00 UTC. From 23:55:00 up to, but not including,
00:05:00 UTC the guarded server-side HTTP dispatch paths refuse new requests
to the game's servers, including retries in every admission mode. This is not
a guarantee for uninstrumented callers, active connections, or other clients. It is computed from UTC epoch time, so leap days, year ends and
daylight saving changes do not move it. The policy is in
`supabase/functions/_shared/provider-reset-window.ts`.

- A request that has a real time limit, one that ends the whole request with its
  response body, starts only if that limit ends before 23:55:00. A 20-second read
  therefore starts no later than just before 23:54:40.
- A request without such a limit may start until 23:55:00 and can still be running
  after that. The table below lists which requests these are.
- The check runs again right before each send, after every step that can wait. Under
  `enforce`, the first check comes before the authority is asked, so a refusal takes
  nothing from the shared budget.
- A refusal is `ProviderResetWindowError`, a local admission refusal. Nothing was
  sent, so a queued job gets its attempt back, no circuit breaker counts it and no
  API key is marked invalid.
- A refused job waits until the pause ends plus a random part as long as the pause, so
  jobs held back resume between 00:05 and 00:15. A longer `Retry-After` hold still
  applies.
- Work that repeats within minutes, such as the guild sync and the realtime batch
  sync, skips its run instead of queueing it.
- Routes and edge functions answer 503 with `Retry-After`. Where a route shows the
  reason, it names the time to try again.
- If the host clock gives no valid time, nothing is sent. That refusal is a plain
  `ProviderAdmissionError`, because there is no time to name.

Which requests have a real limit:

| Request                                                           | Real limit                  |
| ----------------------------------------------------------------- | --------------------------- |
| Player, guild and raid reads by the app, sync worker and rank job | Yes, its own timeout        |
| Guild key test, guild setup, guild role and guild roster lookups  | Yes, its own timeout        |
| API key check, health checks, Loki client and game config read    | Yes, its own timeout        |
| Edge requests sent through `timeoutFetch`                         | Yes, its own timeout        |
| Any request under `enforce`                                       | Yes, the authority ends it  |
| App lookups of the Loki build, a Loki session or a Loki guild     | No, up to twice its timeout |
| Game config refresh, edge Loki session, build and season reads    | No, its end is unknown      |

`fetchWithAbortTimeout` gives the headers and the body a timeout each, which is where
"twice" comes from. Its guild lookups pass `limitCoversBody`, so that one timeout
covers both and the pause is checked against it.

A request already under way when the pause begins is not aborted, because that would
only cause another send later. Its retry is refused. The five minutes on each side of
the reset also absorb small clock differences between hosts, so hosts need normal
time synchronisation.

When an edge function is the one to refuse, its answer carries `reset_pause_until`.
The app turns that back into the same refusal, so a backfill, a season backfill or
an onboarding sync stopped partway keeps its attempt and is not reported as failed
or finished. A batch counts those guilds as deferred.

Health checks of the game's servers are not sent either. They report
`reachable: null` with `deferred: { reason, until }`, which means unknown:

| Report                      | Nothing else wrong | Another service down |
| --------------------------- | ------------------ | -------------------- |
| `/api/health/external-apis` | `unknown`, 200     | `degraded`, 200      |
| `/api/health/detailed`      | `unknown`, 200     | `unhealthy`, 503     |

With nothing else wrong, `allHealthy` and `externalApisHealthy` are `null`, never
`true`. A deferred check alone sends no daily alert email. When another alert does,
the email says which services were not checked and why.

There is no switch that turns the pause off or moves it away from midnight.
`PROVIDER_RESET_WINDOW_UTC` can only widen it. A value counts when it includes all of
23:55 to 00:05 and lasts at most 60 minutes. Any other value is ignored, and the pause
stays 23:55 to 00:05:

| Setting       | Pause in force | Why                           |
| ------------- | -------------- | ----------------------------- |
| not set       | 23:55 to 00:05 | The default                   |
| `23:30-00:30` | 23:30 to 00:30 | Includes the whole default    |
| `23:55-00:00` | 23:55 to 00:05 | Stops at the reset itself     |
| `23:56-00:30` | 23:55 to 00:05 | Opens a minute late           |
| `11:58-12:03` | 23:55 to 00:05 | Misses the reset              |
| `23:00-00:05` | 23:55 to 00:05 | Lasts 65 minutes              |
| `off`         | 23:55 to 00:05 | Not a window in `HH:MM-HH:MM` |

An ignored value raises no warning. The refusals and `deferred.until` name the end of
the pause in force. Node and the edge functions read the setting separately, so set
the same value for both.

What it does not cover: desktop and mobile apps, which send from the user's own
device, WebSocket connections, and any service outside this repository.

## Request ownership

The client polls the authority while awaiting headers and consuming a body. EOF or
fulfilled reader cancellation proves completion. Cancellation is requested before
aborting the transport so a native abort does not erase that proof. An unsettled
cancellation reports uncertainty; the authority retains its capacity until verified
operator recovery. A cancelled fetch awaiting headers has no owned response reader
to prove settlement, so its rejection also retains uncertainty after dispatch. A lost outcome receipt must never cause an automatic resend or
permit release. The existing physical counters increment at the admitted send,
exclude all control exchanges and record zero provider calls for local refusal.

Before enrollment, qualify every runtime's actual physical boundary, scheduling
and typed deferral, account-session ownership, complete telemetry and shutdown
behavior against the released authority. Missing configuration must stay closed.
The default-off state is an integration gate. Turning enforcement off bypasses
central control and is not the emergency shutdown procedure. Use the authority's
disabled policy for shutdown and verify active transport closure plus retained
uncertainty; preserve unrelated application traffic. Coordinate any unenrollment
or rollback with the release owner after stopping provider work.

Synthetic Node and Deno controls cover the closed protocol, privacy, denial,
body ownership, cancellation, retries and physical counts. A loopback HTTP test
checks actual connection closure. They make no requests to live provider servers.
Production policy values, whole-estate monitoring and approved interface/account
dispositions remain separate qualification requirements.
