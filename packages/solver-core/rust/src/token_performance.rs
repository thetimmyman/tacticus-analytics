//! Row order is significant. Season totals add a sweep subtotal once, while
//! loops add each qualifying sweep directly after their ordinary attacks.

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn token_performance(rows: &[f64], references: &[f64], loops: usize) -> Vec<f64> {
    let groups = references.len();
    let (hits, tail) = rows.as_chunks::<4>();
    let n = hits.len();
    if n > 1_000_000
        || !tail.is_empty()
        || !(1..=n).contains(&groups)
        || loops > n
        || references.iter().any(|x| !x.is_finite() || *x < 0.0)
    {
        return Vec::new();
    }
    let mut totals = vec![0.0; 2 * (groups + loops)];
    let mut sweeps = Vec::new();
    for row in hits {
        let (group, lap, damage, sweep) = (row[0], row[1], row[2], row[3]);
        if group.fract() != 0.0
            || !(0.0..groups as f64).contains(&group)
            || lap.fract() != 0.0
            || !(-1.0..loops as f64).contains(&lap)
            || !damage.is_finite()
            || (sweep != 0.0 && sweep != 1.0)
        {
            return Vec::new();
        }
        let g = group as usize;
        let l = (lap >= 0.0).then_some(groups + lap as usize);
        if sweep == 1.0 {
            sweeps.push((g, l, damage));
        } else {
            add(&mut totals, g, damage);
            if let Some(i) = l {
                add(&mut totals, i, damage);
            }
        }
    }
    if sweeps.is_empty() {
        return totals;
    }
    let gates: Vec<_> = references
        .iter()
        .enumerate()
        .map(|(g, &reference)| {
            if reference <= 0.0 {
                f64::INFINITY
            } else {
                reference.max(totals[2 * g] / totals[2 * g + 1].max(1.0))
            }
        })
        .collect();
    let mut extra = vec![0.0; groups * 2];
    for (g, l, damage) in sweeps {
        if damage >= gates[g] {
            add(&mut extra, g, damage);
            if let Some(i) = l {
                add(&mut totals, i, damage);
            }
        }
    }
    for (total, increment) in totals.iter_mut().zip(extra) {
        *total += increment;
    }
    totals
}

fn add(totals: &mut [f64], index: usize, damage: f64) {
    totals[2 * index] += damage;
    totals[2 * index + 1] += 1.0;
}

/// Each group carries ordinary damage/count, cluster and guild references,
/// then its length in the packed list of finishing hits.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn historical_sweeps(groups: &[f64], finishes: &[f64]) -> Vec<f64> {
    adjusted_attempts(groups, finishes, 1)
}

fn adjusted_attempts(groups: &[f64], mut finishes: &[f64], minimum: usize) -> Vec<f64> {
    let (groups, tail) = groups.as_chunks::<5>();
    if !tail.is_empty()
        || groups.len() > 1_000_000
        || groups.len() * minimum > finishes.len()
        || finishes.len() > 1_000_000
    {
        return Vec::new();
    }
    let mut result = Vec::with_capacity(groups.len() * 4);
    for &[total, count, cluster, guild, length] in groups {
        if !total.is_finite()
            || !cluster.is_finite()
            || !guild.is_finite()
            || count.fract() != 0.0
            || count < 0.0
            || (count == 0.0 && total != 0.0)
            || length.fract() != 0.0
            || !(minimum as f64..=finishes.len() as f64).contains(&length)
        {
            return Vec::new();
        }
        let (hits, remaining) = finishes.split_at(length as usize);
        finishes = remaining;
        let average = total / count.max(1.0);
        let gates = [cluster, guild].map(|r| {
            if r > 0.0 {
                r.max(average)
            } else {
                f64::INFINITY
            }
        });
        let mut extra = [0.0; 4];
        for &damage in hits {
            if !damage.is_finite() {
                return Vec::new();
            }
            if damage >= gates[0] {
                add(&mut extra, 0, damage);
            }
            if damage >= gates[1] {
                add(&mut extra, 1, damage);
            }
        }
        // Add the subtotal once, matching the scalar sweep helper.
        result.extend([
            total + extra[0],
            count + extra[1],
            total + extra[2],
            count + extra[3],
        ]);
    }
    if !finishes.is_empty() || result.iter().any(|n| !n.is_finite()) {
        return Vec::new();
    }
    result
}

// Each length delimits one candidate or player in insertion order.
fn valid_lengths(lengths: &[u32], rows: usize) -> bool {
    rows <= 1_000_000
        && lengths.len() <= 1_000_000
        && lengths.iter().map(|&n| u64::from(n)).sum::<u64>() == rows as u64
}

/// Emit hits and weighted percentage followed by adjusted target pairs per sample.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn season_scores(lengths: &[u32], rows: &[f64], finishes: &[f64]) -> Vec<f64> {
    let (targets, tail) = rows.as_chunks::<5>();
    if !tail.is_empty() || !valid_lengths(lengths, targets.len()) {
        return vec![];
    }
    let adjusted = adjusted_attempts(rows, finishes, 0);
    if adjusted.is_empty() {
        return vec![];
    }
    let mut out = Vec::with_capacity(lengths.len() * 2 + adjusted.len());
    let mut start = 0;
    for &length in lengths {
        let end = start + length as usize;
        let values = &adjusted[start * 4..end * 4];
        let mut hits = 0.;
        let mut weighted = 0.;
        for (target, pair) in targets[start..end].iter().zip(values.as_chunks::<4>().0) {
            let reference = target[2];
            let count = pair[1];
            if reference > 0. && count > 0. {
                hits += count;
                weighted += (pair[0] / count / reference - 1.) * count;
            }
        }
        out.extend([
            hits,
            if hits > 0. {
                weighted * 100. / hits
            } else {
                0.
            },
        ]);
        out.extend_from_slice(values);
        start = end;
    }
    out
}

/// Unscored targets carry zero weight. Preserve multiplication and addition order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn target_scores(lengths: &[u32], rows: &[f64]) -> Vec<f64> {
    reduce_targets::<false>(lengths, rows)
}

/// Saved roster, in caller order. Rows carry tokens, one-based tier, score
/// (NaN when unscored) and expected tokens. Only scored rows contribute to
/// expected tokens and the weighted mean. Tier pairs retain first-use order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn saved_leaderboard(lengths: &[u32], rows: &[f64]) -> Vec<f64> {
    let (mut bosses, tail) = rows.as_chunks::<4>();
    if !tail.is_empty() || lengths.len() > 30 || bosses.len() > 900 {
        return vec![];
    }
    let mut result = Vec::with_capacity(lengths.len() * 13);
    for &length in lengths {
        if length > 30 || length as usize > bosses.len() {
            return vec![];
        }
        let (player, rest) = bosses.split_at(length as usize);
        bosses = rest;
        let mut totals = [0.; 5];
        let mut tiers = [[0.; 2]; 4];
        let mut slots = [None; 4];
        let mut used = 0;
        let mut weight = 0.;
        for &[tokens, tier, score, expected] in player {
            if tokens.fract() != 0.
                || !(0.0..=10_000.).contains(&tokens)
                || tier.fract() != 0.
                || !(1.0..=4.).contains(&tier)
                || score.is_infinite()
                || score < 0.
                || !expected.is_finite()
                || expected < 0.
            {
                return vec![];
            }
            if tokens == 0. {
                continue;
            }
            let slot = *slots[tier as usize - 1].get_or_insert_with(|| {
                used += 1;
                used - 1
            });
            tiers[slot][0] = tier;
            tiers[slot][1] += 1.;
            totals[0] += 1.;
            totals[2] += tokens;
            if !score.is_nan() {
                totals[1] += 1.;
                totals[3] += expected;
                totals[4] += score * tokens;
                weight += tokens;
            }
        }
        if weight > 0. {
            totals[4] /= weight;
        }
        if !totals[3].is_finite() || !totals[4].is_finite() {
            return vec![];
        }
        result.extend(totals);
        result.extend_from_slice(tiers.as_flattened());
    }
    if !bosses.is_empty() {
        return vec![];
    }
    result
}

/// Append player-local worst and best indices (-1 for no score). A boss can
/// have a score but no eligible weight. Only a missing score uses NaN.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn briefing_targets(lengths: &[u32], rows: &[f64]) -> Vec<f64> {
    reduce_targets::<true>(lengths, rows)
}

fn reduce_targets<const EXTREMES: bool>(lengths: &[u32], rows: &[f64]) -> Vec<f64> {
    let (mut targets, tail) = rows.as_chunks::<2>();
    if !tail.is_empty() || !valid_lengths(lengths, targets.len()) {
        return vec![];
    }
    let mut out = Vec::with_capacity(lengths.len() * if EXTREMES { 4 } else { 2 });
    for &length in lengths {
        let (player, rest) = targets.split_at(length as usize);
        targets = rest;
        let mut weight = 0.;
        let mut weighted = 0.;
        let (mut worst, mut best) = (-1., -1.);
        let (mut low, mut high) = (f64::INFINITY, f64::NEG_INFINITY);
        for (index, &[tokens, score]) in player.iter().enumerate() {
            if EXTREMES && score.is_nan() && tokens == 0. {
                continue;
            }
            if !tokens.is_finite() || tokens < 0. || !score.is_finite() {
                return vec![];
            }
            if EXTREMES && score < low {
                low = score;
                worst = index as f64;
            }
            if EXTREMES && score > high {
                high = score;
                best = index as f64;
            }
            weight += tokens;
            weighted += score * tokens;
        }
        out.extend([weight, if weight > 0. { weighted / weight } else { 0. }]);
        if EXTREMES {
            out.extend([worst, best]);
        }
    }
    out
}

/// Reduce a battle into its pooled target and optional transfer target.
/// Slots follow first appearance, while references follow sample/target order.
/// Return ordinary totals by slot, then the usual season score payload.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn history_attempts(lengths: &[u32], references: &[f64], battles: &[f64]) -> Vec<f64> {
    let (refs, tail) = references.as_chunks::<3>();
    let (hits, rest) = battles.as_chunks::<4>();
    let n = refs.len();
    if !tail.is_empty()
        || !rest.is_empty()
        || hits.len() > 500_000
        || n == 0
        || n > 2 * hits.len()
        || !valid_lengths(lengths, n)
    {
        return vec![];
    }
    let mut out = vec![0.; 2 * n];
    let (totals, _) = out.as_chunks_mut::<2>();
    let mut finishes = vec![Vec::new(); n];
    for &[pool, candidate, damage, sweep] in hits {
        if !damage.is_finite() || !matches!(sweep, 0. | 1.) || pool == candidate || pool == -1. {
            return vec![];
        }
        for slot in [pool, candidate] {
            if slot == -1. {
                continue;
            }
            if slot.fract() != 0. || !(0.0..n as f64).contains(&slot) {
                return vec![];
            }
            let i = slot as usize;
            if sweep == 1. {
                finishes[i].push(damage);
            } else {
                totals[i][0] += damage;
                totals[i][1] += 1.;
            }
        }
    }
    let mut rows = Vec::with_capacity(5 * n);
    let mut sweeps = Vec::new();
    let mut seen = vec![false; n];
    for &[slot, cluster, guild] in refs {
        if slot.fract() != 0. || !(0.0..n as f64).contains(&slot) {
            return vec![];
        }
        let i = slot as usize;
        let [damage, count] = totals[i];
        if seen[i] || (count == 0. && finishes[i].is_empty()) {
            return vec![];
        }
        seen[i] = true;
        rows.extend([damage, count, cluster, guild, finishes[i].len() as f64]);
        sweeps.extend_from_slice(&finishes[i]);
    }
    let scores = season_scores(lengths, &rows, &sweeps);
    if scores.is_empty() {
        return vec![];
    }
    out.extend(scores);
    out
}

#[cfg(test)]
mod tests {
    use super::{historical_sweeps, token_performance};

    #[test]
    fn briefing_preserves_first_extremes_independent_of_weight() {
        use super::briefing_targets;
        let rows = [0., f64::NAN, 0., -1., 3., 2., 1., 2., 4., 0., 0., 5.];
        assert_eq!(
            briefing_targets(&[5, 0, 1], &rows),
            [8., 1., 1., 2., 0., 0., -1., -1., 0., 0., 0., 0.]
        );
        assert!(briefing_targets(&[1], &[1., f64::NAN]).is_empty());
        assert!(briefing_targets(&[1], &[0., f64::INFINITY]).is_empty());
        assert!(briefing_targets(&[5], &rows).is_empty());
    }

    #[test]
    fn dual_thresholds_and_invalid_buffers() {
        let group = [20., 2., 8., 12., 3.];
        let hits = [9., 10., 12.];
        assert_eq!(historical_sweeps(&group, &hits), [42., 4., 32., 3.]);
        assert!(historical_sweeps(&group[..4], &hits).is_empty());
        assert!(historical_sweeps(&group, &hits[..2]).is_empty());
        assert!(historical_sweeps(&group, &[1.; 4]).is_empty());
        assert!(historical_sweeps(&group, &[1., f64::NAN, 2.]).is_empty());
    }

    #[test]
    fn ties_and_zero_reference() {
        let rows = [
            0., 0., 20., 1., 0., -1., 20., 0., 0., 0., 19., 1., 1., 1., 0., 0., 1., 1., 40., 1.,
        ];
        assert_eq!(
            token_performance(&rows, &[10., 0.], 2),
            [40., 2., 0., 1., 20., 1., 0., 1.]
        );
        assert!(token_performance(&rows, &[10., 0.], 1).is_empty());
        assert!(token_performance(&rows, &[10.], 2).is_empty());
    }
}

#[cfg(test)]
mod score_tests {
    use super::*;
    #[test]
    fn leaderboard_separates_unscored_tokens_and_preserves_tier_order() {
        let rows = [
            [0., 1., 1., 7.],
            [2., 4., f64::NAN, 9.],
            [3., 2., 2., 3.],
            [1., 1., 0., 4.],
            [1., 4., f64::NAN, 0.],
            [5., 3., f64::NAN, 6.],
        ];
        let rows = rows.as_flattened();
        assert_eq!(
            saved_leaderboard(&[5, 1], rows),
            [
                4., 2., 7., 7., 1.5, 4., 2., 2., 1., 1., 1., 0., 0., 1., 0., 5., 0., 0., 3., 1.,
                0., 0., 0., 0., 0., 0.
            ]
        );
        assert!(saved_leaderboard(&[5], rows).is_empty());
        assert!(saved_leaderboard(&[7], rows).is_empty());
        assert!(saved_leaderboard(&[6], &rows[1..]).is_empty());
        assert!(saved_leaderboard(&[1], &[1., 5., 0., 0.]).is_empty());
        assert!(saved_leaderboard(&[1], &[1., 1., f64::INFINITY, 0.]).is_empty());
        assert!(saved_leaderboard(&[31], &[1.; 124]).is_empty());
    }
    #[test]
    fn independent_samples_and_missing_denominators() {
        let rows = [20., 2., 8., 12., 3., 10., 1., 0., 5., 0.];
        assert_eq!(
            season_scores(&[1, 1], &rows, &[9., 10., 12.]),
            [4., 31.25, 42., 4., 32., 3., 0., 0., 10., 1., 10., 1.]
        );
        assert!(season_scores(&[1], &rows, &[]).is_empty());
        assert!(season_scores(&[2], &rows, &[9.]).is_empty());
        assert_eq!(
            target_scores(&[2, 0, 1], &[1., 2., 3., 0., 0., 0.]),
            [4., 0.5, 0., 0., 0., 0.]
        );
        assert!(target_scores(&[u32::MAX, 2], &[1., 1.]).is_empty());
        assert!(target_scores(&[1], &[1., f64::NAN]).is_empty());
    }
    #[test]
    fn transfer_totals_keep_unattributed_hits_in_pool_only() {
        let refs = [0., 10., 0., 2., 10., 30., 1., 10., 5.];
        let hits = [0., 1., 10., 0., 0., 2., 20., 1., 0., -1., 30., 0.];
        assert_eq!(
            history_attempts(&[1, 1, 1], &refs, &hits),
            [
                40., 2., 10., 1., 0., 0., 3., 100., 60., 3., 40., 2., 1., 100., 20., 1., 0., 0.,
                1., 0., 10., 1., 10., 1.
            ]
        );
        assert!(history_attempts(&[3], &refs, &hits[..11]).is_empty());
        assert!(history_attempts(&[3], &refs, &[0., 1., 1., 0., 2., 3., 1., 0.]).is_empty());
        assert!(history_attempts(&[3], &[0.; 9], &hits).is_empty());
    }
}
