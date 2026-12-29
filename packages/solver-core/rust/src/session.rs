//! Players arrive in stable locale order. A stable time sort therefore also
//! resolves simultaneous sessions, without sending player identifiers to WASM.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn season_events(rows: &[f64], players: usize, start: f64, end: f64) -> Vec<f64> {
    let (pairs, tail) = rows.as_chunks::<2>();
    if !tail.is_empty()
        || players == 0
        || players > 1024
        || pairs.len() > 200_000
        || !start.is_finite()
        || !end.is_finite()
        || end <= start
    {
        return vec![];
    }
    let mut events = Vec::with_capacity(pairs.len());
    for &[player, raw] in pairs {
        if player.fract() != 0.0 || player < 0.0 || player >= players as f64 {
            return vec![];
        }
        let at = raw.trunc();
        if at >= start && at < end {
            events.push((at, player as usize));
        }
    }
    events.sort_by(|a, b| a.0.partial_cmp(&b.0).unwrap());
    let mut next = vec![end; players];
    let mut out = vec![0.0; events.len() * 3];
    for (row, (at, player)) in out.as_chunks_mut::<3>().0.iter_mut().zip(events).rev() {
        row.copy_from_slice(&[player as f64, at, next[player]]);
        next[player] = at;
    }
    out
}

// A full bank restarts regeneration at at + tick. A partial bank can
// regenerate once more if its first tick falls inside the residual interval.
#[derive(Clone, Copy)]
pub(crate) struct SpendWindow {
    pub hold: i64,
    pub cutoff: i64,
}

impl SpendWindow {
    pub fn new(at: i64, next: i64, tick: i64, max: usize) -> Self {
        let elapsed = next - at;
        Self {
            hold: max as i64 - elapsed / tick,
            cutoff: at + elapsed % tick,
        }
    }
}

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn spend_windows(rows: &[f64], tick: f64, max: usize) -> Vec<f64> {
    let (pairs, tail) = rows.as_chunks::<2>();
    let valid = |v: f64| v.fract() == 0. && (0.0..=4_000_000_000_000_000.).contains(&v);
    if !tail.is_empty()
        || pairs.len() > 200_000
        || !valid(tick)
        || tick < 1000.
        || !(1..=100).contains(&max)
    {
        return vec![];
    }
    let mut out = vec![0.; rows.len()];
    for (&[at, next], row) in pairs.iter().zip(out.as_chunks_mut::<2>().0) {
        if !valid(at) || !valid(next) || next < at {
            return vec![];
        }
        let window = SpendWindow::new(at as i64, next as i64, tick as i64, max);
        *row = [window.hold as f64, window.cutoff as f64];
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn hold_limits_include_the_last_tick() {
        assert_eq!(
            spend_windows(&[100., 100., 100., 2599., 100., 4100.], 1000., 3),
            [3., 100., 1., 599., -1., 100.]
        );
        for rows in [&[1.][..], &[2., 1.], &[0., f64::NAN]] {
            assert!(spend_windows(rows, 1000., 3).is_empty());
        }
    }
    #[test]
    fn stable_ties_with_per_player_successors() {
        let rows = [0., 9., 0., 3.8, 0., 3., 1., 3., 1., 10., 1., f64::NAN];
        assert_eq!(
            season_events(&rows, 2, 3., 10.),
            [0., 3., 3., 0., 3., 9., 1., 3., 10., 0., 9., 10.]
        );
        assert!(season_events(&rows[..3], 2, 3., 10.).is_empty());
        assert!(season_events(&rows, 1, 3., 10.).is_empty());
    }
}
