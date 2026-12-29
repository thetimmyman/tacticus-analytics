//! Latest player season per boss, compared with every guild hit in that season.
use std::collections::HashMap;

#[derive(Default)]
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
        self.total / self.count as f64
    }
}

struct Latest {
    first: usize,
    season: i64,
    hits: Mean,
}

/// Dense player, dense boss, numeric season, damage. Write each score at
/// the pair's first input index to preserve encounter order across seasons.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn historical_performance(rows: &[f64]) -> Vec<f64> {
    let (hits, tail) = rows.as_chunks::<4>();
    if !tail.is_empty() || hits.len() > 100_000 {
        return vec![];
    }
    let mut guild = HashMap::<_, Mean>::new();
    let mut latest = HashMap::new();
    for (i, &[player, boss, season, damage]) in hits.iter().enumerate() {
        if [player, boss]
            .iter()
            .any(|&id| id.fract() != 0. || id < 0. || id > i as f64)
            || season.fract() != 0.
            || season.abs() > 9_007_199_254_740_991.
            || !damage.is_finite()
            || damage <= 0.
        {
            return vec![];
        }
        let key = (player as usize, boss as usize);
        let season = season as i64;
        guild.entry((key.1, season)).or_default().add(damage);
        let group = latest.entry(key).or_insert_with(|| Latest {
            first: i,
            season,
            hits: Mean::default(),
        });
        if season > group.season {
            group.season = season;
            group.hits = Mean::default();
        }
        if season == group.season {
            group.hits.add(damage);
        }
    }
    let mut scores = vec![f64::NAN; hits.len()];
    for ((_, boss), group) in latest {
        let baseline = guild[&(boss, group.season)].value();
        scores[group.first] = (group.hits.value() / baseline - 1.) * 100.;
    }
    scores
}

#[cfg(test)]
mod tests {
    use super::historical_performance;

    #[test]
    fn older_hits_still_count_toward_other_players_baseline() {
        let hits = [
            [0., 0., 99., 30.],
            [1., 0., 99., 10.],
            [0., 0., 100., 90.],
            [0., 1., 99., 10.],
            [0., 0., 100., 110.],
            [2., 0., 100., 40.],
            [0., 0., 99., 20.],
        ];
        let scores = historical_performance(hits.as_flattened());
        assert_eq!(scores[0], 25.);
        assert_eq!(scores[1], -50.);
        assert_eq!(scores[3], 0.);
        assert_eq!(scores[5], -50.);
        for i in [2, 4, 6] {
            assert!(scores[i].is_nan());
        }
    }

    #[test]
    fn rejects_invalid_history() {
        for rows in [
            &[0., 0., 1.][..],
            &[1., 0., 1., 1.],
            &[0., 0., 0.5, 1.],
            &[0., 0., 1., f64::NAN],
        ] {
            assert!(historical_performance(rows).is_empty());
        }
    }
}
