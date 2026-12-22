# Version and data freshness

This page explains what the backend can and cannot say about the age of its game
config, its player data and the API contracts it uses. Everything described here
is reporting. It never selects, changes, delays or refuses a request.

Nothing here can report that a game version is current. The publisher offers no
documented way to check, so the upstream version is always `unknown` or
`difference-observed`.

## Which contract each provider path has

The publisher documents a developer API that takes a key and no client version,
build string or device details
([overview](https://github.com/SnowprintStudios/tacticus-api),
[schema](https://api.tacticusgame.com/api-docs)). A path on that contract has no
client metadata to keep current, so it cannot be stale in that sense.

- **Documented:** the official `/player`, `/guild` and `/guildRaid` endpoints.
  Client metadata is `not-applicable`.
- **Unknown:** every other official path, including `/guildRaid/<season>` and
  `/guild/<id>/members`. Add one to `DOCUMENTED_KEY_ONLY` in
  `supabase/functions/_shared/version-freshness.ts` only after reading its
  published entry.
- **Undocumented:** the game's own API, CDN and WebSocket hosts. Client metadata
  is `unverified`, because no published source says which value is current. A
  successful response does not change that.

Each `provider_dispatch` and `provider_dispatch_result` event carries these as
`contract` and `client_metadata`.

## Three ages that must not be confused

- **Publisher snapshot:** when the publisher last updated a player's data, from
  the documented `metaData.lastUpdatedOn`. A new response can carry an old
  snapshot.
- **Config retrieval:** when a game config was obtained from its source, from
  `extractedAt`. A recent retrieval says when we last received a copy, not that
  the copy is the newest version.
- **Local load:** when this process read the config. A restart resets it.

## Metrics

The metrics endpoint exposes these series:

- `tacticus_app_config_copy_info{consumer,source,retrieval,upstream_version}`:
  the config copy each consumer holds, always 1. Read the labels, not the value.
- `tacticus_app_config_retrieved_timestamp_seconds{consumer}`: absent when the
  retrieval time is unknown.
- `tacticus_app_config_loaded_timestamp_seconds{consumer}`: local load time.
- `tacticus_app_client_metadata_status{field,status}`: `unverified`,
  `pinned-fallback` or `unknown`. There is no verified status.
- `tacticus_app_player_snapshots_total{snapshot_age}`: player responses decoded
  by the official API client, as `recent`, `old` or `unknown`.
- `tacticus_app_provider_unobserved_path{path,domain,contract}`: known paths that
  send outside the dispatch counters.

The config labels are separate facts. Neither one implies the other.

`source` is where the copy came from: `baked`, `override` or `network`. It is
`missing` when a load found no usable config, and `not-loaded` when nothing in
this process has loaded one yet.

`retrieval` is how long ago the copy was obtained:

- `recent`: within the last 35 days.
- `old`: longer ago than that. The refresh job stamps a retrieval time only when
  the version changes, so an unchanged version also becomes `old`.
- `unknown`: there is no usable retrieval time.

`upstream_version` describes evidence about the version, not its release order:

- `difference-observed`: this process has seen a different version, either in a more
  recently retrieved copy or in the drift check. A different version may indicate drift or a rollback; neither local retrieval time nor the drift check proves which release is latest.
- `unknown`: everything else. A match with the drift check stays `unknown`,
  because that source is undocumented.

The 35 day config limit and the 24 hour snapshot limit are this application's
own choices. The publisher states neither.

Queries to start from:

```promql
# This process observed a different config version; latest remains unknown
tacticus_app_config_copy_info{upstream_version="difference-observed"}

# Config not obtained recently, or with no usable retrieval time
tacticus_app_config_copy_info{retrieval!="recent"}

# A load found no usable config
tacticus_app_config_copy_info{source="missing"}

# Share of player responses carrying a snapshot older than a day
sum(increase(tacticus_app_player_snapshots_total{snapshot_age="old"}[1d]))
  / sum(increase(tacticus_app_player_snapshots_total[1d]))
```

An empty result from the first query does not mean that the config is current.

## What is not measured

- `tacticus_app_provider_calls_total` counts physical sends, including retries
  and excluding cache hits. Six known paths send outside it: key validation, the
  guild rank job, the guild key test, both health probes and config version
  discovery. Their send count is unknown, not zero.
- `tests/unit/network/version-freshness.test.ts` compares that list with the
  tracked source, so a new uncounted sender fails the test. It recognises the
  provider addresses and transports used today. Extend its patterns when adding
  another way to reach a provider.
- State belongs to one process. Only the process that ran the drift check knows
  the version it saw.
- Edge functions have no metrics endpoint. `loki-build-version.ts` reports the
  same two config facts in its `override loaded` log line and warns when it falls
  back to its pinned build string.

## Hard-coded client versions

Eight backend files still contain a fixed client version for undocumented paths.
`scripts/validation/check-upstream-identity.mjs` lists them and fails when a new
file adds one or a listed file no longer has one. Do not update a value by
guessing.

## Moving to supported contracts

1. Serve player, guild and current raid data from the documented endpoints
   wherever they carry the needed fields.
2. Read the published entry for past raid seasons, then classify that path. The
   publisher says historical data is not supported for previous seasons.
3. For data with no documented endpoint, such as game config, war and full
   rosters, ask the publisher for an approved source. Until there is one, those
   paths stay `undocumented` and `unverified`.
