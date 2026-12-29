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

#[cfg(test)]
mod tests {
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
