//! Historic token banks at a single snapshot, in whole Unix seconds.

const TICK: f64 = 43_200.0;
const CAP: f64 = 3.0;

fn valid_time(value: f64) -> bool {
    value.abs() <= 8_640_000_000_000.0 && value.fract() == 0.0
}

/// Return (bank, seconds to next tick) pairs. Zero means no reported tick.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn replay_tokens(
    offsets: &[u32],
    mut times: Vec<f64>,
    start: Option<f64>,
    now: f64,
) -> Vec<f64> {
    if !(2..=10_001).contains(&offsets.len())
        || offsets[0] != 0
        || offsets.last().copied().map(|n| n as usize) != Some(times.len())
        || !offsets.is_sorted()
        || times.len() > 200_000
        || !valid_time(now)
        || start.is_some_and(|t| !valid_time(t))
        || !times.iter().copied().all(valid_time)
    {
        return Vec::new();
    }
    let mut output = Vec::with_capacity(2 * (offsets.len() - 1));
    for &[lo, hi] in offsets.array_windows::<2>() {
        let hits = &mut times[lo as usize..hi as usize];
        hits.sort_unstable_by(f64::total_cmp);
        let Some(mut anchor) = start
            .into_iter()
            .chain(hits.first().copied())
            .reduce(f64::min)
        else {
            output.extend([CAP, 0.0]);
            continue;
        };
        let mut bank = 2.0;
        for (index, at) in hits.iter().copied().chain([now]).enumerate() {
            let ticks = ((at - anchor) / TICK).floor().max(0.0);
            bank += ticks;
            if bank >= CAP {
                bank = CAP;
                anchor = at;
            } else {
                anchor += ticks * TICK;
            }
            if index < hits.len() {
                bank = (bank - 1.0).max(0.0);
            }
        }
        let elapsed = (now - anchor) % TICK;
        let next = if !hits.is_empty() && bank < CAP && elapsed > 0.0 {
            TICK - elapsed
        } else {
            0.0
        };
        output.extend([bank, next]);
    }
    output
}

/// Dense player slot, Unix milliseconds, kind (bomb, prior hit, current hit,
/// current positive hit). Return guild maximum followed by each player's
/// usage, one-based last row, bank and remaining token and bomb seconds.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn guild_replay(rows: &[f64], players: usize, start: Option<f64>, now: f64) -> Vec<f64> {
    let (rows, tail) = rows.as_chunks::<3>();
    if !tail.is_empty() || rows.len() > 200_000 || !(1..=10_000).contains(&players) {
        return vec![];
    }
    #[derive(Default)]
    struct History {
        hits: Vec<f64>,
        last: Option<usize>,
        bomb: Option<f64>,
        used: usize,
        positive: usize,
    }
    let mut histories: Vec<_> = (0..players).map(|_| History::default()).collect();
    let mut maximum = 0;
    for (i, &[slot, ms, kind]) in rows.iter().enumerate() {
        let at = (ms / 1000.).floor();
        if slot.fract() != 0.
            || slot < 0.
            || slot >= players as f64
            || ms.fract() != 0.
            || !valid_time(at)
            || kind.fract() != 0.
            || !(0.0..=3.0).contains(&kind)
        {
            return vec![];
        }
        let h = &mut histories[slot as usize];
        if h.last.is_none_or(|j| ms >= rows[j][1]) {
            h.last = Some(i);
        }
        if kind == 0. {
            h.bomb = Some(h.bomb.unwrap_or(0.).max(at));
        } else {
            h.hits.push(at);
            h.used += usize::from(kind >= 2.);
            h.positive += usize::from(kind == 3.);
            maximum = maximum.max(h.positive);
        }
    }
    let mut offsets = vec![0];
    let mut times = Vec::with_capacity(rows.len());
    for h in &mut histories {
        times.append(&mut h.hits);
        offsets.push(times.len() as u32);
    }
    let banks = replay_tokens(&offsets, times, start, now);
    if banks.is_empty() {
        return vec![];
    }
    let mut result = Vec::with_capacity(1 + players * 5);
    result.push(maximum as f64);
    for (h, bank) in histories.iter().zip(banks.as_chunks::<2>().0) {
        let bomb = h.bomb.map_or(0., |t| (64_800. - (now - t)).max(0.));
        result.extend([
            h.used as f64,
            h.last.map_or(0., |i| (i + 1) as f64),
            bank[0],
            bank[1],
            bomb,
        ]);
    }
    result
}

/// Inclusive millisecond windows. Rows are window, player, timestamp and
/// kind (bomb, replay only, counted battle). Slot zero is the empty history.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn projection_tokens(bounds: &[f64], rows: &[f64], players: usize) -> Vec<f64> {
    let (windows, extra) = bounds.as_chunks::<2>();
    let (rows, tail) = rows.as_chunks::<4>();
    let valid_ms = |ms: f64| ms.fract() == 0. && ms.abs() <= 8_640_000_000_000_000.;
    if !extra.is_empty()
        || !tail.is_empty()
        || !(1..=5).contains(&windows.len())
        || !(1..=10_000).contains(&players)
        || rows.len() > 200_000
        || windows
            .iter()
            .any(|&[lo, hi]| !valid_ms(lo) || !valid_ms(hi) || lo > hi)
    {
        return vec![];
    }
    let mut histories = vec![Vec::new(); players * windows.len()];
    let mut spent = vec![0.; histories.len()];
    for &[season, player, ms, kind] in rows {
        if season.fract() != 0.
            || !(0.0..windows.len() as f64).contains(&season)
            || player.fract() != 0.
            || !(1.0..players as f64).contains(&player)
            || !valid_ms(ms)
            || kind.fract() != 0.
            || !(0.0..=2.0).contains(&kind)
        {
            return vec![];
        }
        let [lo, hi] = windows[season as usize];
        if kind != 0. && (lo..=hi).contains(&ms) {
            let slot = season as usize * players + player as usize;
            histories[slot].push((ms / 1000.).floor());
            if kind == 2. {
                spent[slot] += 1.;
            }
        }
    }
    let mut result = Vec::with_capacity(histories.len() * 3);
    for (season, &[lo, hi]) in windows.iter().enumerate() {
        let base = season * players;
        let mut offsets = vec![0];
        let mut times = Vec::new();
        for hits in &mut histories[base..base + players] {
            times.append(hits);
            offsets.push(times.len() as u32);
        }
        let banks = replay_tokens(
            &offsets,
            times,
            Some((lo / 1000.).floor()),
            (hi / 1000.).floor(),
        );
        for (i, &[bank, next]) in banks.as_chunks::<2>().0.iter().enumerate() {
            result.extend([spent[base + i], bank, next]);
        }
    }
    result
}

/// Rows: milliseconds, one-based current roster slot (zero outside scope),
/// damage (negative for bombs, zero for non-damaging battles).
/// Emit stable event/damage flags, then used, recent, bank and tick per slot.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn planning_history(
    rows: &[f64],
    players: usize,
    start: f64,
    recent: f64,
    now: f64,
) -> Vec<f64> {
    let (rows, tail) = rows.as_chunks::<3>();
    if !tail.is_empty()
        || rows.len() > 200_000
        || !(1..=10_000).contains(&players)
        || !recent.is_finite()
        || start > now
    {
        return vec![];
    }
    let mut histories = vec![Vec::new(); players];
    let mut counts = vec![[0., 0.]; players];
    let mut out = Vec::with_capacity(rows.len() + 4 * players);
    for &[ms, slot, damage] in rows {
        if slot.fract() != 0. || !(0.0..=players as f64).contains(&slot) {
            return vec![];
        }
        if !ms.is_finite() || ms > now {
            out.push(0.);
            continue;
        }
        let active = ms >= recent;
        out.push(f64::from(u8::from(active) + 2 * u8::from(damage > 0.)));
        if slot > 0. && damage >= 0. {
            let i = slot as usize - 1;
            // Season labels determine spend, but only in-window hits debit the bank.
            counts[i][0] += 1.;
            counts[i][1] += f64::from(active);
            if ms >= start {
                histories[i].push((ms / 1000.).floor());
            }
        }
    }
    let mut offsets = vec![0];
    let mut times = Vec::new();
    for mut hits in histories {
        times.append(&mut hits);
        offsets.push(times.len() as u32);
    }
    let banks = replay_tokens(
        &offsets,
        times,
        Some((start / 1000.).floor()),
        (now / 1000.).floor(),
    );
    if banks.len() != 2 * players {
        return vec![];
    }
    for (count, bank) in counts.iter().zip(banks.as_chunks::<2>().0) {
        out.extend(count);
        out.extend(bank);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn planning_windows_keep_spend_separate_from_bank_and_damage() {
        let rows = [
            999.,
            1.,
            8.,
            1000.,
            1.,
            0.,
            2000.,
            2.,
            -1.,
            2000.,
            0.,
            8.,
            2001.,
            1.,
            10.,
            f64::NAN,
            2.,
            9.,
        ];
        assert_eq!(
            planning_history(&rows, 2, 1000., 1000., 2000.),
            [2., 1., 1., 3., 0., 0., 2., 1., 1., 43199., 0., 0., 2., 0.]
        );
        assert!(planning_history(&rows[1..], 2, 1000., 1000., 2000.).is_empty());
        assert!(planning_history(&rows, 1, 1000., 1000., 2000.).is_empty());
    }

    #[test]
    fn empty_early_simultaneous_and_capped() {
        assert_eq!(
            replay_tokens(&[0, 0, 3, 4], vec![1., 0., 0., 43210.], Some(10.), 43211.),
            [3., 0., 1., 43189., 2., 43199.]
        );
        assert_eq!(
            replay_tokens(&[0, 0, 1], vec![0.], None, 43200.),
            [3., 0., 2., 0.]
        );
        assert_eq!(replay_tokens(&[0, 0], vec![], Some(0.), 1.), [2., 0.]);
    }

    #[test]
    fn rejects_entire_invalid_batch() {
        for offsets in [&[1, 1, 1], &[0, 2, 1], &[0, 0, 0]] {
            assert!(replay_tokens(offsets, vec![0.], None, 0.).is_empty());
        }
        for time in [f64::NAN, f64::INFINITY, 1.5] {
            assert!(replay_tokens(&[0, 1], vec![time], None, 0.).is_empty());
        }
    }
}

#[cfg(test)]
mod guild_tests {
    use super::*;

    #[test]
    fn separates_current_usage_positive_hits_and_latest_spend() {
        let rows = [0., 2001., 0., 1., 0., 3., 0., 2000., 2., 0., 2001., 1.];
        assert_eq!(
            guild_replay(&rows, 3, None, 3.),
            [1., 1., 4., 0., 43199., 64799., 1., 2., 1., 43197., 0., 0., 0., 3., 0., 0.]
        );
        assert!(guild_replay(&rows, 1, None, 3.).is_empty());
        assert!(guild_replay(&rows[..11], 3, None, 3.).is_empty());
        assert!(guild_replay(&rows, 3, None, f64::NAN).is_empty());
    }
}

#[cfg(test)]
mod projection_tests {
    use super::*;

    #[test]
    fn inclusive_windows_and_distinct_spend_and_replay_kinds() {
        let windows = [100., 1100., 2000., 3000.];
        let rows = [
            0., 1., 1100., 2., 0., 1., 99., 2., 0., 1., 100., 1., 1., 1., 3001., 2., 1., 1., 2000.,
            0.,
        ];
        assert_eq!(
            projection_tokens(&windows, &rows, 2),
            [0., 2., 0., 1., 0., 43199., 0., 2., 0., 0., 2., 0.]
        );
        assert!(projection_tokens(&windows, &rows[1..], 2).is_empty());
        assert!(projection_tokens(&windows, &rows, 1).is_empty());
        assert!(projection_tokens(&windows[..3], &rows, 2).is_empty());
        assert!(projection_tokens(&[1., 0.], &[], 2).is_empty());
        assert!(projection_tokens(&windows, &[0., 0., f64::NAN, 2.], 2).is_empty());
    }
}
