/// Select a row from each independent history, using cumulative row ends.
/// Pairs are (event, start) in milliseconds. Return one-based indices local
/// to each history, zero for no eligible row and an empty vector on bad input.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn as_of_encounters(times: &[f64], ends: &[u32], snapshot: f64) -> Vec<u32> {
    let (rows, tail) = times.as_chunks::<2>();
    if !tail.is_empty()
        || !snapshot.is_finite()
        || !(1..=2).contains(&ends.len())
        || ends.last().copied().map(|end| end as usize) != Some(rows.len())
    {
        return vec![];
    }

    let mut selected = Vec::with_capacity(ends.len());
    let mut begin = 0;
    for &end in ends {
        let end = end as usize;
        let Some(history) = rows.get(begin..end) else {
            return vec![];
        };
        if history.len() > 1_000 {
            return vec![];
        }
        let mut winner = 0;
        let mut latest = f64::NEG_INFINITY;
        let mut started = f64::NEG_INFINITY;
        for (index, &[event, start]) in history.iter().enumerate() {
            if event.is_nan() || start.is_nan() || event == f64::INFINITY || start == f64::INFINITY
            {
                return vec![];
            }
            if event > snapshot {
                continue;
            }
            // Two missing events compare as NaN in the stable JS sort.
            // Only equal finite events use the start time as a tiebreaker.
            if winner == 0
                || event > latest
                || (event == latest && event.is_finite() && start > started)
            {
                winner = index as u32 + 1;
                latest = event;
                started = start;
            }
        }
        selected.push(winner);
        begin = end;
    }
    selected
}

#[cfg(test)]
mod tests {
    use super::as_of_encounters;

    #[test]
    fn keeps_the_first_exact_tie_and_restarts_indices_for_each_prime() {
        let times = [
            [11., 9.],
            [10., 3.],
            [10., 5.],
            [10., 5.],
            [9., 2.],
            [8., 7.],
        ];
        let times = times.as_flattened();
        assert_eq!(as_of_encounters(times, &[4, 6], 10.), [3, 1]);
        assert_eq!(as_of_encounters(times, &[4, 6], 8.), [0, 2]);
        assert_eq!(as_of_encounters(times, &[0, 6], 10.), [0, 3]);
        assert_eq!(as_of_encounters(times, &[6, 6], 10.), [3, 0]);
    }

    #[test]
    fn missing_events_are_stable_and_lose_to_any_finite_event() {
        let missing = f64::NEG_INFINITY;
        let times = [[missing, 1.], [missing, 5.], [-5., missing], [-5., -9.]];
        let times = times.as_flattened();
        assert_eq!(as_of_encounters(times, &[4], -6.), [1]);
        assert_eq!(as_of_encounters(times, &[4], -5.), [4]);
    }

    #[test]
    fn rejects_invalid_times_partial_rows_and_inconsistent_ranges() {
        for value in [f64::INFINITY, f64::NAN] {
            assert!(as_of_encounters(&[value, 0.], &[1], 0.).is_empty());
            assert!(as_of_encounters(&[0., value], &[1], 0.).is_empty());
            assert!(as_of_encounters(&[0., 0.], &[1], value).is_empty());
        }
        assert!(as_of_encounters(&[0.], &[0], 0.).is_empty());
        for ends in [&[][..], &[0], &[2, 1], &[1, 1, 1]] {
            assert!(as_of_encounters(&[0., 0.], ends, 0.).is_empty());
        }
        let times = vec![0.; 2_000 * 2];
        assert_eq!(as_of_encounters(&times, &[1_000, 2_000], 0.), [1, 1]);
        assert!(as_of_encounters(&times, &[999, 2_000], 0.).is_empty());
    }
}
