#[derive(Clone, Default)]
struct Mean {
    total: f64,
    count: usize,
}

impl Mean {
    fn add(&mut self, damage: f64) {
        self.total += damage;
        self.count += 1;
    }
    fn value(&self) -> f64 {
        self.total / self.count.max(1) as f64
    }
}

/// Independent completeness check for saved scores. Anonymous hits contribute
/// to the boss reference but have no player bucket. Return peak HP by boss
/// followed by qualifying token counts in first-seen player/boss order.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn saved_history(rows: &[f64], bosses: usize, buckets: usize) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<6>();
    if !tail.is_empty()
        || hits.len() > 10_000
        || bosses == 0
        || bosses > hits.len()
        || buckets > hits.len()
    {
        return vec![];
    }
    let mut means = vec![Mean::default(); bosses + buckets];
    let mut out = vec![0.0_f64; bosses + buckets];
    let mut encounters = vec![None; bosses];
    let mut owners = vec![None; buckets];
    for &[boss, bucket, encounter, hp, damage, killed] in hits {
        let b = boss as usize;
        if b >= bosses
            || boss != b as f64
            || !matches!(encounter, 0. | 1. | 2.)
            || !hp.is_finite()
            || hp < 0.
            || !damage.is_finite()
            || damage <= 0.
            || !matches!(killed, 0. | 1.)
            || encounters[b]
                .replace(encounter)
                .is_some_and(|e| e != encounter)
        {
            return vec![];
        }
        out[b] = out[b].max(hp);
        let sweep = killed == 1. && damage < hp;
        if !sweep {
            means[b].add(damage);
        }
        if bucket == -1. {
            continue;
        }
        let p = bucket as usize;
        if p >= buckets || bucket != p as f64 || owners[p].replace(b).is_some_and(|old| old != b) {
            return vec![];
        }
        if !sweep {
            means[bosses + p].add(damage);
        }
    }
    if encounters.contains(&None) || owners.contains(&None) {
        return vec![];
    }
    for (i, mean) in means.iter().enumerate().skip(bosses) {
        out[i] = mean.count as f64;
    }
    for &[boss, bucket, _, hp, damage, killed] in hits {
        if bucket == -1. || killed != 1. || damage >= hp {
            continue;
        }
        let p = bosses + bucket as usize;
        let reference = means[boss as usize].value();
        if reference > 0. && damage >= reference.max(means[p].value()) {
            out[p] += 1.;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::saved_history;
    #[test]
    fn anonymous_reference_and_personal_gate_include_equality() {
        let rows = [
            [0., -1., 1., 100., 20., 0.],
            [0., 0., 1., 100., 40., 0.],
            [0., 0., 1., 120., 39., 1.],
            [0., 0., 1., 100., 40., 1.],
            [0., 1., 1., 100., 30., 1.],
            [1., 2., 0., 100., 90., 1.],
        ];
        assert_eq!(
            saved_history(rows.as_flattened(), 2, 3),
            [120., 100., 2., 1., 0.]
        );
    }

    #[test]
    fn rejects_ambiguous_or_invalid_inputs() {
        let mut rows = [0., 0., 1., 5., 5., 1., 0., 0., 2., 5., 1., 0.];
        assert!(saved_history(&rows, 1, 1).is_empty());
        rows[8] = 1.;
        assert_eq!(saved_history(&rows, 1, 1), [5., 2.]);
        rows[10] = f64::NAN;
        assert!(saved_history(&rows, 1, 1).is_empty());
        assert!(saved_history(&rows[..5], 1, 1).is_empty());
    }
}
