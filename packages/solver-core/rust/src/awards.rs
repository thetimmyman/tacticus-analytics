//! Champion statistics only. Medal averages use a different sweep rule.

/// Rows are player index, damage, and positive maximum HP for finishing hits
/// (zero otherwise). Output is damage, counted hits, sweeps, one-shots, crashes.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn award_totals(rows: &[f64], players: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<3>();
    if !tail.is_empty() || hits.len() > 1_000_000 || !(1..=hits.len()).contains(&players) {
        return Vec::new();
    }
    let mut totals = vec![0.0; players * 5];
    for &[player, damage, finish_hp] in hits {
        if player.fract() != 0.0
            || !(0.0..players as f64).contains(&player)
            || !damage.is_finite()
            || !finish_hp.is_finite()
            || finish_hp < 0.0
        {
            return Vec::new();
        }
        let i = player as usize * 5;
        if damage <= 0.0 {
            totals[i + 4] += 1.0;
        } else if damage < finish_hp {
            totals[i + 2] += 1.0;
        } else {
            totals[i] += damage;
            totals[i + 1] += 1.0;
            if finish_hp > 0.0 {
                totals[i + 3] += 1.0;
            }
        }
    }
    totals
}

#[cfg(test)]
mod tests {
    use super::award_totals;

    #[test]
    fn crashes_precede_sweeps_and_full_kills_count() {
        let rows = [0., 0., 8., 1., 7., 8., 1., 8., 8., 0., 4., 0.];
        assert_eq!(
            award_totals(&rows, 2),
            [4., 1., 0., 0., 1., 8., 1., 1., 1., 0.]
        );
        assert!(award_totals(&rows[..11], 2).is_empty());
        assert!(award_totals(&rows, 1).is_empty());
        assert!(award_totals(&[0., f64::NAN, 0.], 1).is_empty());
        assert!(award_totals(&[], 0).is_empty());
    }
}
