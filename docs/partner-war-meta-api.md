# Partner war meta API

Read-only, calculated guild war statistics for an external reader that holds
the partner key. It is off unless the operator sets `PARTNER_WAR_META_API_KEY`.

## What it serves

Aggregates keyed by hero ids only:

- **Lineups**: full five-hero teams, on offense or defense, with uses, wins,
  losses, win rate and average score.
- **Cores**: 2 to 5 heroes that appear together, with the flex picks seen
  around them.

The numbers combine battles recorded by guilds on this site with the public
statistics archive imported from tacticus.xyz. Each response names both in
`sources`.

The aggregate endpoints never serve individual wars, battles, guilds or players. Adding
a field is a decision about what leaves the site, not a routine change.

## Access

Send the key as a bearer token:

```
Authorization: Bearer <PARTNER_WAR_META_API_KEY>
```

A missing or wrong key gets `401`. While the key is not configured on the
server every request gets `500`, so an unset secret can never open the routes.
To revoke access, rotate or remove the key and restart the web process.

## Endpoints

The aggregate routes are `GET` under `/api/wars/partner/v1`.

### `/lineups`

| Parameter            | Default   | Notes                                           |
| -------------------- | --------- | ----------------------------------------------- |
| `side`               | `offense` | `offense` or `defense`                          |
| `seasons`            | latest 4  | comma-separated season numbers                  |
| `season_count`       | `4`       | how many recent seasons when `seasons` is unset |
| `battlefield_levels` | all       | comma-separated, 1 to 5                         |
| `min_uses`           | `3`       | drop teams seen fewer times                     |
| `limit`              | `100`     | at most 500                                     |

Returns `{ side, lineups, filters, sources }`. Each lineup has `lineup_id`,
`units_json`, `machine_of_war`, `uses`, `wins`, `losses`, `win_rate`,
`avg_score`. `filters` lists the seasons and battlefield levels that have data.

### `/cores`

Same parameters as `/lineups` (`min_uses` defaults to `5`), plus `core_size`
(2 to 5, default `3`). Returns `{ side, core_size, cores, filters, sources }`.
Each core has `core_id`, `core_heroes`, `core_size`, `total_uses`, `wins`,
`win_rate`, `flex_options`.

## Example

```
curl -H "Authorization: Bearer $KEY" \
  "https://example.com/api/wars/partner/v1/lineups?side=defense&battlefield_levels=3&limit=50"
```

## Optional Guild War snapshot

Two additional GET routes are disabled unless separately configured. They
accept a distinct bearer credential, not the aggregate key, and neither
queries the live war database.

- `/exports` returns the installed completed season, snapshot SHA-256, schema
  version and field coverage, including `knownWarRound`.
- `/attempts?snapshot=<sha256>&offset=0&limit=200` pages through that approved
  snapshot (maximum 500 rows). Follow `nextOffset` until it is null. A replaced
  snapshot returns 404; reload the index rather than mixing pages.

Schema version 2 provides observed lineups and progression, map ID and evidence,
outcome, score and an in-game `warRound` (1–6 or null). Keep the response's
`season` with the rows when grouping by season and round. The export omits
exact timestamps, player and guild identifiers, raw logs and unverified
equipment. Missing observations stay null. It is a privacy-filtered sample,
not a census or a guarantee of anonymity.

Operators must review rights, linkability and the retained sample for this
specific audience. When making the same sample available on multiple hosts,
use the same approved bytes and verify every unit against both releases. Mount only the approved artifact read-only and set
`PARTNER_WAR_SNAPSHOT_PATH` (absolute), `PARTNER_WAR_SNAPSHOT_SHA256`, and
`PARTNER_WAR_SNAPSHOT_API_KEY`. The file must use known native game unit IDs.
Unconfigured, invalid, unsupported or mismatched files fail closed. Configure
an edge request limit, verify auth/paging with synthetic data first, and never
publish the snapshot as a static asset. Unset the snapshot key and restart all
replicas to revoke access; downloaded copies cannot be recalled.
