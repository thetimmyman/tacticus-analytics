# Guild raid planning

These terms distinguish saved local planning inputs from current activity.

## Raid dashboard

**Lap** means one pass through the raid rotation. The latest recorded lap is
current in the newest season and the last lap in an earlier season.

**Bosses hit** counts distinct bosses with a recorded result on the lap.
The comparison uses the most bosses recorded on any lap of that season.

**Season damage** includes the guild’s recorded damage across rarities.
Choosing rarities narrows the target comparisons and token counts.

**Damage per token** in the lap ledger compares Legendary and Mythic damage
with tokens from the same two rarities. Other selections show the counts
separately because the damage report retains its original scope.

## Imported character rosters

**Roster observation**: The database-timed identity assigned before an authorized
player read. It orders overlapping results for the current mapping owner.

**Roster verification**: A complete player response has been mapped and committed
for that owner. Its age starts at observation time, including when values are
unchanged. Token freshness and imported row-change times have separate meanings.

**Snapshot receipt**: The retained outcome of one roster observation. A replay
returns the same outcome without extending verification or rewriting rows.

## Language

**Imported raid history**:
Raid events for a guild and season saved in the local workspace.
_Avoid_: Live raid state

**Captured season configuration**:
The preserved boss rotation and stage configuration for a raid season.
_Avoid_: Current rotation when referring to a saved season

**Saved season outlook**:
A planning estimate based on imported raid history and captured season configuration, evaluated at an explicit as-of time. It uses the current saved roster rather than reconstructing historical membership.
_Avoid_: Live forecast

**As-of time**:
The instant within the selected raid season from which a saved season outlook is calculated.
_Avoid_: Import time, refresh time

**Spendable by season end**:
The modeled tokens available for further attacks through the selected season's end, including future regeneration and limited by the remaining season token allowance.
_Avoid_: Current token bank

**Projected cap risk**:
A model flag that at least one token could be wasted before the selected season ends at the player's observed attack pace. Display rounding does not determine the flag.
_Avoid_: Guaranteed token loss

**Saved assignment intent**:
The player token allocations and boss choices saved for one guild and selected imported season. Saving intent does not prove that an attack schedule is feasible at every instant in the season.
_Avoid_: Executed attacks, current player preferences

**Replace saved assignments**:
Save the complete assignment intent and boss choices for the selected season together. Omitted assignments and boss choices are removed from that season; other seasons are preserved.
_Avoid_: Merge assignments

**Clear saved assignments and boss choices for this season**:
Remove both parts of the selected season's saved intent. This preserves other seasons, raid history, planning targets and player preferences.
_Avoid_: Reset everything

**Unknown write outcome**:
A save or clear was attempted but its committed result could not be confirmed. Reload the current saved season before deciding whether to retry.
_Avoid_: Save failed when the result is unknown

**Saved queue calculation**:
A preview calculated from imported raid history, captured season configuration and the current saved roster at an explicit as-of time. Saving its allocations records assignment intent rather than executed attacks.
_Avoid_: Live queue, applied attacks

**Projected stage start**:
An estimated stage start based on completed historical stage durations, with a twelve-hour fallback when history is missing. Later stages depend on prior bosses being cleared; projected starts do not guarantee future clearance or attendance.
_Avoid_: Scheduled kill time

**Token feasibility at projected starts**:
A check that the unchanged calculated allocations can spend the modeled player token banks at the preview's projected stage starts, respecting regeneration, the token cap and season end. It does not establish that future bosses will be cleared.
_Avoid_: Guaranteed executable plan

**Uncalculated intent**:
Assignment intent with manually edited token counts. Prior calculated stage projections and feasibility no longer describe it; saving validates the supported intent constraints without proving a timed attack schedule.
_Avoid_: Recalculated plan

## Guild membership

**Guild roster evidence**:
A complete member list from the documented guild response, bound to the expected upstream guild. Missing or mismatched guild identity, an empty roster, or malformed members provide no membership authority. Reuse stays within the authorized operation.

## Cluster membership

**Leave cluster**:
A guild leader takes their own guild out of its cluster. The guild and every one of its
member mappings lose the cluster in one transaction, so its members lose the cluster's
shared views at once. The guild keeps its members, roles, logins and syncing, and can join
another cluster with an invite code. The leader who created the cluster cannot leave it.
_Avoid_: Delete guild, remove guild

**Disable guild**:
A cluster leader stops a guild's syncing. The guild stays in the cluster and its members
keep their access; it can be switched back on.
_Avoid_: Delete guild, leave cluster

## Season recaps

**Raid loop**
A pass through the repeating sets of one Guild Raid season. Its token cost includes side bosses and finishing attacks. Only complete passes contribute to the loop average.

**War participation**
An attack recorded for a member in a selected Guild War. A roster entry alone does not establish eligibility for every war.
