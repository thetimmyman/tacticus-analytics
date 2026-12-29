//! Both guilds supply capture evidence before incomplete wars are excluded.

/// Battles are triples of (first event slot or zero, source, end of HP slice).
/// HP states are missing, present, or positive number. Return battle outcomes
/// (skipped, failed, captured), then one match flag per event in input order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_zone_captures(battles: &[u32], after: &[u8], events: &[u32]) -> Vec<u8> {
    let (rows, remainder) = battles.as_chunks::<3>();
    if !remainder.is_empty()
        || rows.len() > 100_000
        || after.len() > rows.len() * 6
        || !(1..=100_000).contains(&events.len())
    {
        return Vec::new();
    }
    let mut result = vec![0; rows.len() + events.len()];
    let (outcomes, matches) = result.split_at_mut(rows.len());
    let mut start = 0;
    for (&[slot, source, end], outcome) in rows.iter().zip(outcomes) {
        let Some(units) = after.get(start..end as usize) else {
            return Vec::new();
        };
        start = end as usize;
        if (slot != 0 && events.get(slot as usize - 1) != Some(&slot))
            || units.iter().any(|&state| state > 2)
        {
            return Vec::new();
        }
        let failed = match source {
            0 if units.is_empty() && slot == 0 => continue,
            1 if units.is_empty() && slot == 0 => true,
            // A surviving defender overrides the recorded win.
            2 if !units.is_empty() => units.contains(&2),
            // Without defenders only a full attacker wipe counts as a loss.
            3 => !units.is_empty() && units.iter().all(|&hp| hp == 0),
            _ => return Vec::new(),
        };
        *outcome = if failed { 1 } else { 2 };
        if !failed && slot != 0 {
            matches[slot as usize - 1] = 1;
        }
    }
    if start != after.len() {
        return Vec::new();
    }
    for (i, &slot) in events.iter().enumerate() {
        if slot == 0 || slot as usize > i + 1 || events[slot as usize - 1] != slot {
            return Vec::new();
        }
        matches[i] = matches[slot as usize - 1];
    }
    result
}

#[cfg(test)]
mod tests {
    use super::war_zone_captures;

    #[test]
    fn evidence_is_directional_and_preserves_rows_and_repeated_events() {
        let battles = [
            [0, 0, 0], // missing result
            [0, 1, 0], // explicit loss
            [1, 2, 2], // one surviving defender
            [2, 2, 4], // dead defenders
            [1, 3, 6], // attacker wipe
            [4, 3, 7], // present zero HP is not missing
            [0, 3, 7], // untracked capture without lineup data
            [2, 2, 8], // a subsequent failure cannot erase a capture
        ];
        assert_eq!(
            war_zone_captures(
                battles.as_flattened(),
                &[0, 2, 1, 0, 0, 0, 1, 2],
                &[1, 2, 2, 4, 5]
            ),
            [0, 1, 1, 2, 1, 2, 2, 1, 0, 1, 1, 1, 0]
        );
    }

    #[test]
    fn rejects_invalid_offsets_evidence_and_event_references() {
        for rows in [
            &[1, 2][..],
            &[1, 2, 2],
            &[1, 2, 1, 1, 3, 0],
            &[1, 3, 0],
            &[2, 3, 1],
            &[1, 4, 1],
            &[0, 1, 1],
        ] {
            assert!(war_zone_captures(rows, &[0], &[1]).is_empty());
        }
        assert!(war_zone_captures(&[1, 2, 1], &[3], &[1]).is_empty());
        assert!(war_zone_captures(&[2, 3, 0], &[], &[1, 1]).is_empty());
        for events in [&[][..], &[0], &[2, 2], &[1, 1, 2]] {
            assert!(war_zone_captures(&[1, 3, 0], &[], events).is_empty());
        }
    }
}
