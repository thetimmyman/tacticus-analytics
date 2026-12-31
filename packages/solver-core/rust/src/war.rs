//! Personal war points. The caller supplies only eligible member rows in battle order.
fn cap(scores: &mut [f64]) -> f64 {
    if scores.len() < 5 {
        return f64::INFINITY;
    }
    scores.sort_unstable_by(f64::total_cmp);
    let mut best = 3.0;
    let mut limit = f64::INFINITY;
    for (i, pair) in scores.windows(2).enumerate() {
        let ratio = pair[1] / pair[0];
        if ratio > best && pair[1] >= 5000.0 && (scores.len() - i - 1) * 5 <= scores.len() * 2 {
            best = ratio;
            limit = pair[0];
        }
    }
    if limit.is_finite() && limit % 25.0 == 1.0 {
        limit -= 1.0;
    }
    limit
}

// Match Math.round even for negative ties. Round after each scored attack.
fn round2(value: f64) -> f64 {
    let scaled = value * 100.0;
    let lower = scaled.floor();
    if scaled - lower >= 0.5 {
        (lower + 1.0) / 100.0
    } else {
        lower / 100.0
    }
}

/// Input triples (war, player, outcome) and pairs (points, multiplier).
/// Each player gets points, multiplier, then counts in outcome order:
/// oneshot, cleanup, loss, NPC, no result, missing HP, no living defenders.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_ranking(
    indices: &[u32],
    values: &[f64],
    war_count: usize,
    player_count: usize,
) -> Vec<f64> {
    aggregate::<3>(
        indices,
        values,
        war_count,
        player_count,
        |row, multiplier| Some((row[2], multiplier)),
    )
}

// Defender low bits: missing, dead, alive. Bit 2 marks an unowned NPC.
// Attackers mark missing after-HP, buffs mark Medicae.
fn score(
    status: u32,
    defenders: &[u8],
    attackers: &[u8],
    buffs: &[u8],
    stored: f64,
) -> Option<(u32, f64)> {
    match status {
        0 => return Some((4, 0.0)),
        1 => return Some((2, 1.0)),
        2 => {}
        _ => return None,
    }
    let mut npc = !defenders.is_empty();
    let mut known = npc;
    let mut alive = 0;
    for &unit in defenders {
        npc &= unit & 4 != 0;
        match unit & !4 {
            0 => known = false,
            1 => {}
            2 => alive += 1,
            _ => return None,
        }
    }
    if npc {
        return Some((3, 1.25));
    }
    if !known {
        return Some((5, 0.0));
    }
    if alive == 0 {
        return Some((6, 0.0));
    }
    let missing = attackers.iter().filter(|&&v| v == 1).count();
    let lost = if stored > 0.0 || missing == attackers.len() {
        stored
    } else {
        missing as f64
    };
    let medicae = buffs.iter().filter(|&&v| v == 1).count() as f64;
    let multiplier = 2.5 + 0.25 * medicae - 0.25 * (5.0 - f64::from(alive)) - 0.05 * lost;
    Some((u32::from(alive < 5), round2(multiplier)))
}

/// (war, player, result, defender end, attacker end, buff end), paired with
/// (points, stored losses). Reuse the same caps and ordered player reduction.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn war_battle_ranking(
    indices: &[u32],
    values: &[f64],
    signals: &[u8],
    war_count: usize,
    player_count: usize,
) -> Vec<f64> {
    if signals.len() > 1_600_000 || indices.last().copied() != Some(signals.len() as u32) {
        return Vec::new();
    }
    let mut start = 0;
    aggregate::<6>(indices, values, war_count, player_count, |row, stored| {
        let [_, _, status, d, a, b] = *row;
        let defenders = signals.get(start..d as usize)?;
        let attackers = signals.get(d as usize..a as usize)?;
        let buffs = signals.get(a as usize..b as usize)?;
        start = b as usize;
        if attackers.iter().chain(buffs).any(|&v| v > 1) {
            return None;
        }
        score(status, defenders, attackers, buffs, stored)
    })
}

fn aggregate<const N: usize>(
    indices: &[u32],
    values: &[f64],
    war_count: usize,
    player_count: usize,
    mut classify: impl FnMut(&[u32; N], f64) -> Option<(u32, f64)>,
) -> Vec<f64> {
    let (rows, index_tail) = indices.as_chunks::<N>();
    let (scores, value_tail) = values.as_chunks::<2>();
    if !index_tail.is_empty()
        || !value_tail.is_empty()
        || rows.len() != scores.len()
        || rows.len() > 100_000
        || !(1..=50).contains(&war_count)
        || !(1..=rows.len()).contains(&player_count)
    {
        return Vec::new();
    }
    let mut groups = vec![Vec::new(); war_count];
    let mut totals = vec![[0.0; 9]; player_count];
    for (row, &[points, value]) in rows.iter().zip(scores) {
        let (war, player) = (row[0], row[1]);
        let Some((outcome, multiplier)) = classify(row, value) else {
            return Vec::new();
        };
        if war as usize >= war_count
            || player as usize >= player_count
            || outcome > 6
            || !points.is_finite()
            || !value.is_finite()
            || !multiplier.is_finite()
        {
            return Vec::new();
        }
        if points > 0.0 {
            groups[war as usize].push(points);
        }
        let total = &mut totals[player as usize];
        total[2 + outcome as usize] += 1.0;
        if outcome < 4 {
            total[1] = round2(total[1] + multiplier);
        }
    }
    let caps: Vec<_> = groups.iter_mut().map(|group| cap(group)).collect();
    // Excluded attacks still contribute to both the cap and personal points.
    for (row, &[points, _]) in rows.iter().zip(scores) {
        totals[row[1] as usize][0] += points.min(caps[row[0] as usize]);
    }
    if totals.iter().all(|t| t[0].is_finite() && t[1].is_finite()) {
        totals.into_flattened()
    } else {
        Vec::new()
    }
}

#[cfg(test)]
mod tests {
    use super::{cap, score, war_battle_ranking, war_ranking};

    #[test]
    fn battle_precedence_and_casualties() {
        assert_eq!(score(0, &[4], &[], &[], 0.), Some((4, 0.)));
        assert_eq!(score(1, &[4], &[], &[], 0.), Some((2, 1.)));
        assert_eq!(score(2, &[4, 6], &[], &[], 0.), Some((3, 1.25)));
        assert_eq!(score(2, &[4, 2], &[], &[], 0.), Some((5, 0.)));
        assert_eq!(score(2, &[1], &[], &[], 0.), Some((6, 0.)));
        assert_eq!(score(2, &[2; 5], &[1, 1], &[1, 0, 1], 0.), Some((0, 3.)));
        assert_eq!(score(2, &[2], &[0, 1], &[], 2.), Some((1, 1.4)));
        assert_eq!(score(2, &[2], &[0, 1], &[], 0.), Some((1, 1.45)));
    }

    #[test]
    fn battle_offsets_and_totals() {
        let rank =
            |rows: &[u32]| war_battle_ranking(rows, &[100., 0., 50., 0.], &[2, 0, 1, 1], 1, 1);
        assert_eq!(
            rank(&[0, 0, 2, 1, 3, 4, 0, 0, 1, 4, 4, 4]),
            [150., 2.7, 0., 1., 1., 0., 0., 0., 0.]
        );
        assert!(rank(&[0, 0, 2, 1, 3, 4, 0, 0, 1, 3, 4, 4]).is_empty());
        assert!(rank(&[0, 0, 2, 1, 5, 4, 0, 0, 1, 4, 4, 4]).is_empty());
        assert!(rank(&[0, 0, 2, 1, 3, 3, 0, 0, 1, 3, 3, 3]).is_empty());
    }

    #[test]
    fn gap_boundaries_and_first_blood() {
        assert_eq!(cap(&mut [5000., 126., 100., 50., 5000.]), 125.);
        assert_eq!(cap(&mut [50., 100., 126., 5000.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 126., 4999., 4999.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 2000., 6000., 6000.]), f64::INFINITY);
        assert_eq!(cap(&mut [50., 100., 5000., 5000., 5000.]), f64::INFINITY);
    }

    #[test]
    fn separate_wars_and_round_each_addition() {
        let rows = [
            0, 0, 0, 1, 0, 1, 0, 1, 2, 0, 1, 3, 0, 1, 4, 0, 0, 5, 1, 1, 6,
        ];
        let values = [
            100., 1.125, 9000., 1.125, 125., 1., 150., 1.25, 176., 0., 8000., 0., -2., 0.,
        ];
        assert_eq!(
            war_ranking(&rows, &values, 2, 2),
            [9275., 2.26, 1., 1., 0., 0., 0., 1., 0., 448., 2.25, 0., 0., 1., 1., 1., 0., 1.]
        );
        assert_eq!(super::round2(-1.125), -1.12);
    }

    #[test]
    fn rejects_partial_or_invalid_batches() {
        for row in [
            &[0, 0][..],
            &[0, 0, 0, 0],
            &[1, 0, 0],
            &[0, 1, 0],
            &[0, 0, 7],
        ] {
            assert!(war_ranking(row, &[1., 1.], 1, 1).is_empty());
        }
        for values in [
            &[1.][..],
            &[1., 1., 1.],
            &[f64::NAN, 0.],
            &[1., f64::INFINITY],
        ] {
            assert!(war_ranking(&[0, 0, 0], values, 1, 1).is_empty());
        }
    }
}
