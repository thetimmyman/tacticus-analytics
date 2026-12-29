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

#[cfg(test)]
mod tests {
    use super::*;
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
