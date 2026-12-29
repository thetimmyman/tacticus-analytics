//! Reduce one encounter in source order. Rows contain bonus, damage (NaN
//! means absent), creation time in milliseconds and a nonempty-team flag.
//! Return five display indices, best team (or first), highest damage and
//! the count strictly above the optional benchmark.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn seasonal_replays(input: &[f64], benchmark: f64) -> Vec<u32> {
    let (rows, tail) = input.as_chunks::<4>();
    if !tail.is_empty() || !(5..=2500).contains(&rows.len()) {
        return vec![];
    }
    let mut top = [(f64::NEG_INFINITY, 0); 5];
    let mut team = None;
    let mut highest = (f64::NEG_INFINITY, f64::NEG_INFINITY, 0);
    let mut above = 0;
    for (i, &[bonus, damage, created, units]) in rows.iter().enumerate() {
        let score =
            bonus + if damage.is_nan() { 0.0 } else { damage } + created / 100_000_000_000.0;
        if !score.is_finite() || !matches!(units, 0.0 | 1.0) {
            return vec![];
        }
        let index = i as u32;
        if score > top[4].0 {
            let slot = top.partition_point(|&(other, _)| other >= score);
            top[slot..].rotate_right(1);
            top[slot] = (score, index);
        }
        if units == 1.0 && team.is_none_or(|(best, _)| score > best) {
            team = Some((score, index));
        }
        // The original reduction visits rows in descending score order.
        let value = if damage.is_nan() { -1.0 } else { damage };
        if value > highest.0 || (value == highest.0 && score > highest.1) {
            highest = (value, score, index);
        }
        above += u32::from(damage > benchmark);
    }
    let mut result = top.map(|(_, index)| index).to_vec();
    result.extend([team.unwrap_or(top[0]).1, highest.2, above]);
    result
}

#[cfg(test)]
mod tests {
    use super::seasonal_replays;

    #[test]
    fn stable_ties_and_team_below_display_cutoff() {
        let mut rows = [[0., 10., 0., 0.]; 6];
        rows[3][2] = 1000.;
        rows[5] = [0., f64::NAN, 0., 1.];
        let input = rows.as_flattened();
        assert_eq!(seasonal_replays(input, 9.), [3, 0, 1, 2, 4, 5, 3, 5]);
        assert!(seasonal_replays(&input[1..], 9.).is_empty());
    }
}
