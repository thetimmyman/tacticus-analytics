//! Each season or lap target starts with hit and member counts, followed by
//! (member, damage or -1 for missing, sweep). Member order is first appearance.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn recap_scores(rows: &[f64]) -> Vec<f64> {
    score_groups(rows, None)
}

/// One squad slot per hit (one-based, zero for no lineup). After each group's
/// scores append damage, best or -1, most uses, number of tied squads and the
/// first local hit index of each. The caller resolves ties in its own locale.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn recap_targets(rows: &[f64], squads: &[u32]) -> Vec<f64> {
    score_groups(rows, Some(squads))
}

fn score_groups(mut rows: &[f64], mut squads: Option<&[u32]>) -> Vec<f64> {
    let slots = squads.map_or(0, <[u32]>::len);
    if rows.len() > 1_000_000 || slots > rows.len() / 3 {
        return vec![];
    }
    let mut uses = vec![0_u32; slots];
    let mut firsts = Vec::new();
    let mut out = Vec::new();
    let mut values = Vec::new();
    while !rows.is_empty() {
        let [n, members, rest @ ..] = rows else {
            return vec![];
        };
        let (count, size) = (*n as usize, *members as usize);
        if count == 0
            || count > rest.len() / 3
            || count as f64 != *n
            || size == 0
            || size > count
            || size as f64 != *members
        {
            return vec![];
        }
        let (hits, tail) = rest.split_at(count * 3);
        rows = tail;
        let hits = hits.as_chunks::<3>().0;
        let start = out.len();
        out.resize(start + 2 + size * 5, 0.);
        let (summary, players) = out[start..].split_at_mut(2);
        let players = players.as_chunks_mut::<5>().0;
        values.clear();
        let (mut sum, mut eligible, mut total) = (0., 0., 0.);
        for &[index, damage, sweep] in hits {
            let id = index as usize;
            if id >= size
                || id as f64 != index
                || damage.fract() != 0.
                || !(-1.0..=4294967295.).contains(&damage)
                || !matches!(sweep, 0.0 | 1.0)
            {
                return vec![];
            }
            let [tokens, dealt, best, scored, points] = &mut players[id];
            if *tokens == 0. {
                *best = -1.;
            }
            *tokens += 1.;
            if damage >= 0. {
                total += damage;
                values.push(damage);
                *dealt += damage;
                *best = f64::max(*best, damage);
            }
            if damage > 0. && sweep == 0. {
                sum += damage;
                eligible += 1.;
                *scored += 1.;
                *points += damage;
            }
        }
        summary[0] = if values.is_empty() {
            -1.
        } else {
            values.sort_unstable_by(f64::total_cmp);
            (values[values.len() / 2] + values[(values.len() - 1) / 2]) / 2.
        };
        let best = values.last().copied().unwrap_or(-1.);
        let avg = if eligible > 0. { sum / eligible } else { 0. };
        summary[1] = avg;
        // Freeze the gate before adding any qualifying finishes.
        values.clear();
        for &[tokens, _, _, scored, points] in players.iter() {
            if tokens == 0. {
                return vec![];
            }
            values.push(if scored > 0. {
                avg.max(points / scored)
            } else {
                avg
            });
        }
        if avg > 0. {
            for &[index, damage, sweep] in hits {
                let id = index as usize;
                if sweep == 1. && damage >= values[id] {
                    players[id][3] += 1.;
                    players[id][4] += damage;
                }
            }
        }
        if let Some(ids) = squads {
            let Some((group, remaining)) = ids.split_at_checked(count) else {
                return vec![];
            };
            squads = Some(remaining);
            out.extend([total, best]);
            if !squad_leaders(group, &mut uses, &mut firsts, &mut out) {
                return vec![];
            }
        }
    }
    if squads.is_some_and(|rest| !rest.is_empty()) {
        return vec![];
    }
    out
}

// Clear only touched slots. A team used across laps starts at zero in each.
fn squad_leaders(
    group: &[u32],
    uses: &mut [u32],
    firsts: &mut Vec<usize>,
    out: &mut Vec<f64>,
) -> bool {
    let mut peak = 0;
    for (row, &id) in group.iter().enumerate() {
        if id == 0 {
            continue;
        }
        let Some(count) = uses.get_mut(id as usize - 1) else {
            return false;
        };
        if *count == 0 {
            firsts.push(row);
        }
        *count += 1;
        peak = peak.max(*count);
    }
    out.extend([f64::from(peak), 0.]);
    let tied = out.len() - 1;
    for row in firsts.drain(..) {
        let count = &mut uses[group[row] as usize - 1];
        if *count == peak {
            out.push(row as f64);
        }
        *count = 0;
    }
    out[tied] = (out.len() - tied - 1) as f64;
    true
}

/// Slot count followed by (clear target, completed stage or -1, damage or -1).
/// Missing damage consumes a token but never contributes to either median.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn recap_stages(input: &[f64]) -> Vec<f64> {
    let Some((&size, data)) = input.split_first() else {
        return vec![];
    };
    let (rows, tail) = data.as_chunks::<3>();
    if input.len() > 1_000_000 || !tail.is_empty() {
        return vec![];
    }
    stage_medians(size, rows.iter().copied())
}

fn stage_medians(size: f64, rows: impl Iterator<Item = [f64; 3]>) -> Vec<f64> {
    let n = size as usize;
    if n == 0 || n as f64 != size || n > rows.size_hint().1.unwrap_or(0) * 2 {
        return vec![];
    }
    let mut battles = 0;
    let mut values = vec![Vec::<u32>::new(); n];
    let mut output = vec![0.; n * 2];
    for [target, stage, damage] in rows {
        battles += 1;
        if target < 0.
            || target == stage
            || damage.fract() != 0.
            || !(-1.0..=4294967295.).contains(&damage)
        {
            return vec![];
        }
        for slot in [target, stage] {
            if slot == -1. {
                continue;
            }
            let index = slot as usize;
            if index >= n || index as f64 != slot {
                return vec![];
            }
            output[index * 2] += 1.;
            if damage >= 0. {
                values[index].push(damage as u32);
            }
        }
    }
    if n > battles * 2 {
        return vec![];
    }
    for (pair, group) in output
        .as_chunks_mut::<2>()
        .0
        .iter_mut()
        .zip(values.iter_mut())
    {
        let len = group.len();
        pair[1] = if len == 0 {
            -1.
        } else {
            let (left, upper, _) = group.select_nth_unstable(len / 2);
            let lower = if len.is_multiple_of(2) {
                left.iter().max().copied().unwrap_or(*upper)
            } else {
                *upper
            };
            (f64::from(lower) + f64::from(*upper)) / 2.
        };
    }
    output
}

/// Counts of stage slots, members, clocks and squads. Each event supplies
/// target, pooled stage, damage, member, side flag, lap, clear, start, end,
/// squad. A missing member denotes a non-battle, which still affects time.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn recap_activity(input: &[f64]) -> Vec<f64> {
    let [slots, members, clocks, squads, data @ ..] = input else {
        return vec![];
    };
    let (events, tail) = data.as_chunks::<10>();
    let n = events.len();
    let valid = |x: f64, limit: usize| x >= 0. && x.fract() == 0. && x < limit as f64;
    if input.len() > 1_000_000
        || !tail.is_empty()
        || !valid(*slots, 2 * n + 1)
        || !valid(*members, n + 1)
        || !valid(*clocks, 2 * n + 1)
        || !valid(*squads, n + 1)
    {
        return vec![];
    }
    let mut players = vec![[0.; 3]; *members as usize];
    let mut times = vec![(0., f64::INFINITY, f64::NEG_INFINITY); *clocks as usize];
    let mut counts = vec![0.; *squads as usize];
    for &[target, stage, damage, member, side, lap, clear, start, end, team] in events {
        let battle = member != -1.;
        if battle {
            if !valid(member, players.len())
                || !valid(side, 2)
                || damage.fract() != 0.
                || !(-1.0..=4294967295.).contains(&damage)
            {
                return vec![];
            }
            let p = &mut players[member as usize];
            p[0] += 1.;
            p[1] += damage.max(0.);
            p[2] += side;
        } else if target != -1. || stage != -1. || team != -1. || damage != -1. {
            return vec![];
        }
        if lap == -1. {
            if !battle || clear != -1. || target != -1. || stage != -1. || team != -1. {
                return vec![];
            }
            continue;
        }
        if lap == clear || !valid(lap, times.len()) || !valid(clear, times.len()) {
            return vec![];
        }
        for index in [lap, clear] {
            let (tokens, first, last) = &mut times[index as usize];
            if battle {
                *tokens += 1.;
            }
            if start.is_nan() || end.is_nan() {
                *first = f64::NEG_INFINITY;
            } else if start.fract() != 0.
                || end.fract() != 0.
                || start.abs() > 8.64e15
                || end.abs() > 8.64e15
            {
                return vec![];
            } else {
                *first = first.min(start);
                *last = last.max(end);
            }
        }
        if battle {
            if side != 0. && stage != -1. {
                return vec![];
            }
            if team != -1. {
                if side != 0. || !valid(team, counts.len()) {
                    return vec![];
                }
                counts[team as usize] += 1.;
            }
        }
    }
    let mut out = stage_medians(
        *slots,
        events
            .iter()
            .filter(|row| row[3] != -1. && row[5] != -1.)
            .map(|row| [row[0], row[1], row[2]]),
    );
    if out.is_empty() || counts.contains(&0.) {
        return vec![];
    }
    for player in players {
        if player[0] == 0. {
            return vec![];
        }
        out.extend(player);
    }
    for (tokens, first, last) in times {
        let duration = last - first;
        out.extend([
            tokens,
            if duration.is_finite() && duration >= 0. {
                duration
            } else {
                -1.
            },
        ]);
    }
    out.extend(counts);
    out
}

#[cfg(test)]
mod tests {
    #[test]
    fn activity_keeps_unindexed_members_and_bomb_times() {
        use super::recap_activity;
        let mut input = [
            2., 2., 2., 1., 1., 0., 7., 0., 0., 0., 1., 4., 6., 0., -1., -1., -1., -1., 0., 0., 1.,
            2., 8., -1., -1., -1., -1., 1., 1., -1., -1., 0., 0., -1.,
        ];
        assert_eq!(
            recap_activity(&input),
            [1., 7., 1., 7., 1., 7., 0., 1., 0., 1., 1., 6., 1., 6., 1.]
        );
        assert!(recap_activity(&input[..33]).is_empty());
        for i in [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13] {
            let old = input[i];
            input[i] = f64::INFINITY;
            assert!(recap_activity(&input).is_empty());
            input[i] = old;
        }
    }
    #[test]
    fn stage_and_clear_medians() {
        use super::recap_stages;
        assert_eq!(
            recap_stages(&[4., 1., 0., 7., 2., -1., -1., 3., 0., 0.]),
            [2., 3.5, 1., 7., 1., -1., 1., 0.]
        );
        assert!(recap_stages(&[1., 0., -1.]).is_empty());
        assert!(recap_stages(&[1., 0., 1., 5.]).is_empty());
    }
    use super::{recap_scores, recap_targets};
    #[test]
    fn targets_keep_first_tied_hits_and_clear_counts_between_laps() {
        let rows = [
            4., 1., 0., 40., 0., 0., 60., 1., 0., 0., 0., 0., -1., 0., 3., 1., 0., 0., 0., 0., 30.,
            0., 0., 20., 0., 1., 1., 0., -1., 0.,
        ];
        let squads = [2, 1, 2, 1, 2, 1, 1, 0];
        assert_eq!(
            recap_targets(&rows, &squads),
            [
                40., 40., 4., 100., 60., 2., 100., 100., 60., 2., 2., 0., 1., 20., 25., 3., 50.,
                30., 2., 50., 50., 30., 2., 1., 1., -1., 0., 1., 0., -1., 0., 0., 0., -1., 0., 0.,
            ]
        );
    }

    #[test]
    fn targets_reject_invalid_or_misaligned_squad_columns() {
        let rows = [1., 1., 0., 0., 0., 1., 1., 0., 2., 0.];
        for squads in [&[1][..], &[1, 0, 1], &[1, u32::MAX]] {
            assert!(recap_targets(&rows, squads).is_empty());
        }
        assert!(recap_targets(&rows[..9], &[1, 1]).is_empty());
    }

    #[test]
    fn frozen_gate_and_missing_damage() {
        assert_eq!(
            recap_scores(&[4., 2., 0., 100., 0., 0., 200., 1., 0., 100., 1., 1., -1., 0.]),
            [100., 100., 3., 400., 200., 3., 400., 1., 0., -1., 0., 0.]
        );
        assert!(recap_scores(&[1., 1., 1., 0., 0.]).is_empty());
        assert!(recap_scores(&[1., 1., 0.]).is_empty());
    }
}
