//! Each season or lap target starts with hit and member counts, followed by
//! (member, damage or -1 for missing, sweep). Member order is first appearance.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn recap_scores(mut rows: &[f64]) -> Vec<f64> {
    if rows.len() > 1_000_000 {
        return vec![];
    }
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
        let start = out.len();
        out.extend([-1., 0.]);
        let players = out.len();
        out.resize(players + size * 5, 0.);
        values.clear();
        let (mut sum, mut eligible) = (0., 0.);
        for hit in hits.as_chunks::<3>().0 {
            let (id, damage, sweep) = (hit[0] as usize, hit[1], hit[2]);
            if id >= size
                || id as f64 != hit[0]
                || damage.fract() != 0.
                || !(-1.0..=4294967295.).contains(&damage)
                || !matches!(sweep, 0.0 | 1.0)
            {
                return vec![];
            }
            let i = players + id * 5;
            if out[i] == 0. {
                out[i + 2] = -1.;
            }
            out[i] += 1.;
            if damage >= 0. {
                values.push(damage);
                out[i + 1] += damage;
                out[i + 2] = f64::max(out[i + 2], damage);
            }
            if damage > 0. && sweep == 0. {
                sum += damage;
                eligible += 1.;
                out[i + 3] += 1.;
                out[i + 4] += damage;
            }
        }
        if !values.is_empty() {
            values.sort_unstable_by(f64::total_cmp);
            out[start] = (values[values.len() / 2] + values[(values.len() - 1) / 2]) / 2.;
        }
        let avg = if eligible > 0. { sum / eligible } else { 0. };
        out[start + 1] = avg;
        // Freeze the gate before adding any qualifying finishes.
        values.clear();
        for p in out[players..].as_chunks::<5>().0 {
            if p[0] == 0. {
                return vec![];
            }
            values.push(if p[3] > 0. { avg.max(p[4] / p[3]) } else { avg });
        }
        if avg > 0. {
            for hit in hits.as_chunks::<3>().0 {
                let id = hit[0] as usize;
                if hit[2] == 1. && hit[1] >= values[id] {
                    let i = players + id * 5;
                    out[i + 3] += 1.;
                    out[i + 4] += hit[1];
                }
            }
        }
    }
    out
}

/// Slot count followed by (clear target, completed stage or -1, damage or -1).
/// Missing damage consumes a token but never contributes to either median.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn recap_stages(input: &[f64]) -> Vec<f64> {
    let Some((&size, data)) = input.split_first() else {
        return vec![];
    };
    let (rows, tail) = data.as_chunks::<3>();
    let n = size as usize;
    if input.len() > 1_000_000
        || !tail.is_empty()
        || n == 0
        || n > rows.len() * 2
        || n as f64 != size
    {
        return vec![];
    }
    let mut values = vec![Vec::<u32>::new(); n];
    let mut output = vec![0.; n * 2];
    for &[target, stage, damage] in rows {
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

#[cfg(test)]
mod tests {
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
    use super::recap_scores;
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
