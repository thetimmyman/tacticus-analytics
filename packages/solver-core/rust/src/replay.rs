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

#[cfg(test)]
mod tests {
    use super::*;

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
