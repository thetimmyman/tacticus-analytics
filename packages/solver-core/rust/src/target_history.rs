// Two rarities, five sets each, main and both prime encounters.
pub(super) const COHORTS: usize = 2 * 5 * 3;

#[derive(Clone, Copy, Default)]
pub(super) struct Damage {
    total: f64,
    pub attacks: usize,
}

impl Damage {
    pub fn add(&mut self, damage: f64) {
        self.total += damage;
        self.attacks += 1;
    }

    pub fn average(self) -> f64 {
        self.total / self.attacks.max(1) as f64
    }
}

#[derive(Clone, Copy, Default)]
pub(super) struct Cohort {
    tokens: f64,
    bosses: usize,
    pub samples: usize,
}

impl Cohort {
    // Every boss contributes once, regardless of its sample size. Keep
    // division and insertion order stable before the caller rounds up.
    pub fn include(&mut self, hp: f64, damage: Damage) -> Option<f64> {
        let tokens = hp / damage.average();
        self.tokens += tokens;
        self.bosses += 1;
        self.samples += damage.attacks;
        (tokens > 0. && self.tokens.is_finite()).then_some(tokens)
    }

    pub fn mean(self) -> f64 {
        self.tokens / self.bosses.max(1) as f64
    }
}

/// Hits are (slot index, non-sweep damage). Slots are (cohort, HP) in
/// first-hit order. Return the hit count, damage means, then cohort means.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn target_token_history(hits: &[f64], slots: &[f64]) -> Vec<f64> {
    let (hits, hit_tail) = hits.as_chunks::<2>();
    let (slots, slot_tail) = slots.as_chunks::<2>();
    if !hit_tail.is_empty()
        || !slot_tail.is_empty()
        || hits.len() > 10_000
        || slots.is_empty()
        || slots.len() > hits.len()
    {
        return vec![];
    }

    let mut totals = vec![Damage::default(); slots.len()];
    for &[index, damage] in hits {
        let i = index as usize;
        if i >= slots.len() || index != i as f64 || !damage.is_finite() || damage <= 0. {
            return vec![];
        }
        totals[i].add(damage);
    }

    let mut output = Vec::with_capacity(1 + slots.len() + COHORTS);
    output.push(hits.len() as f64);
    let mut cohorts = [Cohort::default(); COHORTS];
    for (&[cohort, hp], damage) in slots.iter().zip(totals) {
        let i = cohort as usize;
        if i >= COHORTS
            || cohort != i as f64
            || !hp.is_finite()
            || hp < 0.
            || damage.attacks == 0
            || !damage.average().is_finite()
        {
            return vec![];
        }
        output.push(damage.average());
        if hp > 0. && cohorts[i].include(hp, damage).is_none() {
            return vec![];
        }
    }
    output.extend(cohorts.map(Cohort::mean));
    output
}

#[cfg(test)]
mod tests {
    use super::target_token_history;

    #[test]
    fn separates_primes_and_rarities_and_keeps_damage_without_hp() {
        let hits = [
            [0., 100.],
            [1., 10.],
            [2., 25.],
            [1., 40.],
            [3., 25.],
            [4., 5.],
        ];
        let slots = [[0., 500.], [0., 500.], [0., 0.], [1., 150.], [29., 45.]];
        let result = target_token_history(hits.as_flattened(), slots.as_flattened());
        assert_eq!(&result[..8], &[6., 100., 25., 25., 25., 5., 12.5, 6.]);
        assert_eq!(&result[8..35], &[0.; 27]);
        assert_eq!(result[35], 9.);
    }

    #[test]
    fn refuses_broken_pairs_slots_and_unusable_numbers() {
        let hit = [0., 10.];
        let slot = [0., 100.];
        for hits in [
            &hit[..1],
            &[0.5, 10.],
            &[1., 10.],
            &[0., 0.],
            &[0., f64::NAN],
        ] {
            assert!(target_token_history(hits, &slot).is_empty());
        }
        for slots in [
            &slot[..1],
            &[30., 1.],
            &[-1., 1.],
            &[0., f64::INFINITY],
            &[0., -1.],
        ] {
            assert!(target_token_history(&hit, slots).is_empty());
        }
        assert!(target_token_history(&hit.repeat(2), &slot.repeat(2)).is_empty());
        assert!(target_token_history(&hit.repeat(10_001), &slot).is_empty());
        assert!(target_token_history(&[0., f64::MAX, 0., f64::MAX], &slot).is_empty());
    }
}
