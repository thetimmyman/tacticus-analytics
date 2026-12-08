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

It never serves wars, battles, guilds or players: no rows, names or ids. Adding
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

Both are `GET` under `/api/wars/partner/v1`.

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
