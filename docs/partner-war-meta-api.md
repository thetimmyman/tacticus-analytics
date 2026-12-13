# Partner war meta API

Read-only, calculated guild war statistics for an external reader that holds
the partner key. It is off unless the operator sets `PARTNER_WAR_META_API_KEY`.

## What it serves

Aggregates keyed by hero ids only:

- **Lineups**: full five-hero teams, on offense or defense, with uses, wins,
  losses, win rate and average score.
- **Cores**: 2 to 5 heroes that appear together, with the flex picks seen
  around them.

Lineups and cores combine battles recorded by guilds on this site with the
public statistics archive imported from tacticus.xyz. These two responses name
both in `sources`. Counters use recorded matchup evidence only.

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

### `/counters`

Send `defenders` (five distinct,
comma-separated hero IDs) and `battlefield_level` (1–5). Optional:
`board_id`, `defender_mow`, and `limit` (default 10, range 1–10).

Returns `{ counters }` with attempts, captures, war counts, separate exact
and partial defense groups (five, four, or three shared heroes), and evidence
coverage. Same-board evidence needs a retained board and available conflict
data. Counts are drawn from this site's recorded completed wars, not the
public aggregate archive. The same-board and pooled groups can overlap.
Five attempts across at least two wars are required to list a team;
that floor does not establish a predictive win rate. Missing defense HP
does not establish a capture. No player, guild, or war identifiers,
per-battle builds, or exact timestamps are returned. A `503` with
`Retry-After` means evidence is temporarily unavailable.

## Example

```
curl -H "Authorization: Bearer $KEY" \
  "https://example.com/api/wars/partner/v1/lineups?side=defense&battlefield_levels=3&limit=50"
```

## Completed-season anonymized battle attempts

Two additional `GET` routes under `/api/wars/partner/v1` use the same
`Authorization: Bearer <PARTNER_WAR_META_API_KEY>` credential to serve
anonymized per-battle attempts from completed Guild War seasons:

### `/exports`

Lists all completed seasons with recorded battles (`{ schemaVersion, exports }`).
Each entry includes `season`, `schemaVersion` (`2`), `wars`, `totalAttempts`,
and `battlefieldLevels`. Seasons with an active war in progress are omitted
until completed.

### `/attempts`

| Parameter           | Required | Notes                                        |
| ------------------- | -------- | -------------------------------------------- |
| `season`            | yes      | Completed season number from `/exports`      |
| `offset`            | no       | Default `0` (up to `500000`)                 |
| `limit`             | no       | Default `200`, at most `500`                 |
| `battlefield_level` | no       | Filter to one battlefield level (`1` to `5`) |

Returns `{ schemaVersion, season, totalAttempts, offset, limit, nextOffset, attempts }`.
Follow `nextOffset` until it is `null`. Unknown or in-progress seasons return
`404`.

Each attempt row includes `warRound` (`1`–`6` or `null`), `battlefieldLevel`,
`zoneType`, `board` (`{ id, evidence }`, where conflicted or unrecorded boards
return `{ id: null, evidence: "unknown" }`), `attacker` and `defender` hero
arrays (observed `id`, `rank`, `xpLevel`, `starLevel`, `progressionIndex`,
`activeAbilityLevel`, `passiveAbilityLevel`, and HP fields where recorded),
`attackerMachine`, `defenderMachine`, `attempt`, `attemptDebuff`, `buffs`,
`outcome` (`capture`, `no_capture`, or `unknown`), and `score`.

All player IDs, player names, guild IDs/names, war IDs, and battle timestamps
are stripped. Duplicate mirror rows from guilds in the same war are
deduplicated. All responses carry `Cache-Control: private, no-store`.
