//! Stamina at exact millisecond instants, shared by season planning and saved queues.
#[derive(Clone, Copy)]
pub(crate) struct Stamina {
    pub at: i64,
    pub available: usize,
    pub next: Option<i64>,
    pub spent: usize,
}

impl Stamina {
    pub fn regenerate(&mut self, max: usize, interval: i64, to: i64) -> i64 {
        let mut time = self.at;
        self.at = to;
        while self.available < max {
            let tick = self.next.unwrap_or(time + interval).max(time);
            if tick > to {
                self.next = Some(tick);
                return 0;
            }
            time = tick;
            self.available += 1;
            self.next = None;
        }
        self.next = None;
        (to - time) / interval
    }

    pub fn debit(&mut self, max: usize, interval: i64, count: usize) {
        if count > 0 && self.available == max {
            self.next = Some(self.at + interval);
        }
        self.available -= count;
        self.spent += count;
    }
}

/// Banks contain available tokens, time to next tick (zero at cap) and prior spend.
/// Replay (player index, tokens, elapsed ms) rows. Multiple spends at the same
/// instant cannot regenerate between them. Return final season totals only when
/// every spend succeeds. The caller retains the canonical failure diagnostics.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn replay_allocations(
    banks: &[f64],
    spends: &[f64],
    max: usize,
    regen_ms: f64,
    limit: usize,
) -> Vec<u32> {
    let (players, tail) = banks.as_chunks::<3>();
    let (events, extra) = spends.as_chunks::<3>();
    if !tail.is_empty()
        || !extra.is_empty()
        || !(1..=30).contains(&players.len())
        || events.len() > 50 * 90
        || !(1..=100).contains(&max)
        || !(1..=10_000).contains(&limit)
        || !(1.0..=crate::MAX_SAFE_INT_F64).contains(&regen_ms)
        || regen_ms.fract() != 0.
    {
        return vec![];
    }
    let whole = |v: f64, bound: f64| (0.0..=bound).contains(&v) && v.fract() == 0.;
    let mut states = Vec::with_capacity(players.len());
    for &[available, next, spent] in players {
        if !whole(available, max as f64)
            || !whole(next, regen_ms)
            || (available == max as f64) != (next == 0.)
            || !whole(spent, limit as f64)
        {
            return vec![];
        }
        states.push(Stamina {
            at: 0,
            available: available as usize,
            next: (next > 0.).then_some(next as i64),
            spent: spent as usize,
        });
    }
    let mut previous = 0.;
    for &[index, amount, at] in events {
        if !whole(index, (states.len() - 1) as f64)
            || !whole(amount, max as f64)
            || !whole(at, crate::MAX_SAFE_INT_F64)
            || at < previous
        {
            return vec![];
        }
        previous = at;
        let state = &mut states[index as usize];
        state.regenerate(max, regen_ms as i64, at as i64);
        let count = amount as usize;
        if count > state.available || state.spent + count > limit {
            return vec![];
        }
        state.debit(max, regen_ms as i64, count);
    }
    states.iter().map(|s| s.spent as u32).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exact_tick_capped_pause_and_season_limit() {
        let run =
            |events: &[f64]| replay_allocations(&[2., 1., 25., 3., 0., 0.], events, 3, 10., 28);
        assert_eq!(
            run(&[0., 1., 0., 0., 2., 1., 1., 3., 50., 1., 1., 60.]),
            [28, 4]
        );
        assert!(run(&[0., 1., 0., 0., 2., 0.]).is_empty());
        assert!(run(&[0., 3., 1., 0., 1., 11.]).is_empty());
        assert!(run(&[1., 3., 50., 1., 1., 59.]).is_empty());
        assert!(run(&[1., 2., 0., 1., 2., 0.]).is_empty());
    }

    #[test]
    fn rejects_bad_clock_or_event_without_partial_totals() {
        let run = |banks: &[f64], spends: &[f64]| replay_allocations(banks, spends, 3, 10., 28);
        assert!(run(&[3., 1., 0.], &[]).is_empty());
        assert!(run(&[2., 0., 0.], &[]).is_empty());
        for bad in [f64::NAN, 0.5, -1., 1.] {
            assert!(run(&[3., 0., 0.], &[0., 1., 0., bad, 1., 1.]).is_empty());
        }
        assert!(run(&[3., 0., 0.], &[0., 1., 5., 0., 1., 4.]).is_empty());
        assert!(run(&[3., 0., 0.], &[0., 1.]).is_empty());
    }
}
