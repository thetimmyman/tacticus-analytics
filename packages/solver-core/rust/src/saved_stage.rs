use std::collections::HashMap;

struct Occurrence {
    row: usize,
    first: f64,
    last: f64,
    attempts: usize,
}

/// Input is window-admitted (season, stage, loop, epoch ms). Return the input
/// count then triples of (first qualifying row, median seconds, sample count).
/// Emit rolling groups first so replacing a value keeps its original Map slot.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn saved_stage_medians(input: &[f64], current: f64) -> Vec<f64> {
    let (rows, tail) = input.as_chunks::<4>();
    if !tail.is_empty()
        || rows.len() > 10_000
        || !(1.0..=999_999.0).contains(&current)
        || current.fract() != 0.
    {
        return vec![];
    }
    let mut latest = 0.0_f64;
    let mut by_key = HashMap::new();
    let mut occurrences = Vec::new();
    for (i, &[season, stage, lap, at]) in rows.iter().enumerate() {
        if !(1.0..=current).contains(&season)
            || season.fract() != 0.
            || !(0.0..=9.0).contains(&stage)
            || stage.fract() != 0.
            || [lap, at]
                .iter()
                .any(|v| !(0.0..=crate::MAX_SAFE_INT_F64).contains(v) || v.fract() != 0.)
        {
            return vec![];
        }
        if season == current {
            latest = latest.max(at);
        }
        let key = (season as u32, stage as u8, lap as u64);
        let index = by_key.entry(key).or_insert_with(|| {
            occurrences.push(Occurrence {
                row: i,
                first: at,
                last: at,
                attempts: 0,
            });
            occurrences.len() - 1
        });
        let entry = &mut occurrences[*index];
        entry.first = entry.first.min(at);
        entry.last = entry.last.max(at);
        entry.attempts += 1;
    }

    let mut groups = HashMap::new();
    let mut rolling: Vec<(usize, Vec<f64>)> = Vec::new();
    let mut active = Vec::new();
    for entry in occurrences {
        if entry.attempts < 3 || entry.first == entry.last {
            continue;
        }
        let [season, stage, lap, _] = rows[entry.row];
        let seconds = (entry.last - entry.first) / 1000.;
        if season == current {
            if entry.last < latest {
                active.push((entry.row, seconds));
            }
        } else {
            let index = groups.entry((stage as u8, lap as u64)).or_insert_with(|| {
                rolling.push((entry.row, Vec::new()));
                rolling.len() - 1
            });
            rolling[*index].1.push(seconds);
        }
    }
    let mut result = Vec::with_capacity(1 + 3 * (rolling.len() + active.len()));
    result.push(rows.len() as f64);
    for (row, mut spans) in rolling {
        spans.sort_unstable_by(f64::total_cmp);
        let middle = spans.len() / 2;
        // Convert each span to seconds before averaging, as in the JS model.
        let median = if spans.len().is_multiple_of(2) {
            (spans[middle - 1] + spans[middle]) / 2.
        } else {
            spans[middle]
        };
        result.extend([row as f64, median, spans.len() as f64]);
    }
    for (row, seconds) in active {
        result.extend([row as f64, seconds, 1.]);
    }
    result
}

#[cfg(test)]
mod tests {
    use super::saved_stage_medians;

    #[test]
    fn orders_by_qualifying_occurrence_and_excludes_every_tied_latest_stage() {
        let mut rows = vec![[1., 2., 0., 10.], [3., 0., 0., 40.]];
        for (season, stage, end) in [
            (3., 2., 17.),
            (1., 1., 11.),
            (2., 2., 7.),
            (2., 1., 13.),
            (3., 1., 40.),
            (1., 5., 0.),
        ] {
            for time in [end, 0., end] {
                rows.push([season, stage, 0., time]);
            }
        }
        assert_eq!(
            saved_stage_medians(rows.as_flattened(), 3.),
            [
                20.,
                5.,
                (0.011 + 0.013) / 2.,
                2.,
                8.,
                0.007,
                1.,
                2.,
                0.017,
                1.
            ]
        );
    }

    #[test]
    fn keeps_large_loops_distinct_and_rejects_bad_rows() {
        let mut rows = Vec::new();
        for lap in [0., 4_294_967_296., crate::MAX_SAFE_INT_F64] {
            for at in [1., 1., 2.] {
                rows.push([1., 9., lap, at]);
            }
        }
        assert_eq!(
            saved_stage_medians(rows.as_flattened(), 2.),
            [9., 0., 0.001, 1., 3., 0.001, 1., 6., 0.001, 1.]
        );
        for i in 0..4 {
            let mut row = rows[0];
            row[i] = f64::NAN;
            assert!(saved_stage_medians(&row, 2.).is_empty());
        }
        assert!(saved_stage_medians(&[1., 0., 1.], 2.).is_empty());
        assert!(saved_stage_medians(&vec![1.; 40_004], 2.).is_empty());
    }
}
