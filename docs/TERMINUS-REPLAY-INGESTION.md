# Terminus Replay Ingestion

The scheduled `/api/cron/terminus-replay-ingest` route fetches the curated
Terminus Maximus replay library, normalizes candidates, and stages or publishes
them through the shared external-replay ingest path.

## Visibility

Terminus Maximus replays are community data and public by design (operator
ruling 2026-09-04); changing this would change the audience for community data.

## Sources and identity

The library lists recordings hosted elsewhere. Each has one key, `host:id`, in
`external_key`: `youtube:<video id>` or `raidman:<sha256>`. The key decides what
is a duplicate. One Raidman recording listed by several libraries is one replay
that keeps all their names (`source_libraries`). A Raidman recording and a
YouTube video are never merged, even when they may show the same battle.

Nothing is downloaded or copied. A link is opened only if it points to a known
host, and it is rebuilt from the id. Raidman answers 404 for public pages that
work in a browser, so the status code does not show that a replay is gone.

`source_date_basis` says what the date means: `battle` (Raidman) or `upload`
(YouTube). A new host needs a provider in
`app/lib/guild-ops/external-replay-identity.ts`, its key format in both
`external_key` checks, and tests for both.

## Season

The season is the one whose lineup has that boss, map and tier, nearest to the
date and at most one season away. It stays empty, never guessed, when none or
two fit equally well, when a battle was recorded outside that season, or when a
video was uploaded before that season began or more than one season later.

Published replays are never refreshed, so mount the past lineups (below) before
the first import. Without them, more replays stay without a season.

Lineups come from the same place as the rest of the app: the public snapshot in
`data/loki-api`, corrected by the optional private mount in
`LOKI_CONFIG_OVERRIDE_DIR`. `GlobalConfig.json.gz` there covers the current seasons
and `season-lineups.json.gz` past ones. The newest capture of a season wins.

## What gets published

A candidate is published when it has a trusted link, a boss and a title. Other
gaps, such as an unknown hero name, are recorded in its flags. The rest waits in
the review queue, and a review decision is never overwritten.

## Rollback

Apply the migration before the app that needs it. To go back, roll the app back
first; the previous release works on the new columns. The SQL rollback refuses
to run while linked-only replays are published, or while the queue holds rows
that only `external_key` identifies.
