//! Compare unweighted lineup P90 means and total usage across two seasons.
#[derive(Default, Clone, Copy)]
struct Season {
    damage: f64,
    usage: f64,
    count: u32,
}

impl Season {
    fn mean(self) -> f64 {
        self.damage / self.count.max(1) as f64
    }
}

fn change(now: f64, before: f64) -> f64 {
    if before > 0.0 {
        (now - before) / before * 100.0
    } else if now > 0.0 {
        100.0
    } else {
        0.0
    }
}

// Math.round breaks negative half ties toward positive infinity.
fn rounded(n: f64) -> f64 {
    if n.fract() == -0.5 {
        n.ceil()
    } else {
        n.round()
    }
}

/// Triples of first-seen team index, P90 and usage, current season first.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn season_trends(input: &[f64], current: usize, teams: usize) -> Vec<f64> {
    let (rows, tail) = input.as_chunks::<3>();
    if !tail.is_empty()
        || rows.len() > 100_000
        || current > rows.len()
        || teams > rows.len()
        || teams > 4096
    {
        return Vec::new();
    }
    let mut groups = vec![[Season::default(); 2]; teams];
    for (i, &[id, damage, usage]) in rows.iter().enumerate() {
        if id != id as usize as f64 || !damage.is_finite() || !usage.is_finite() || usage == 0.0 {
            return Vec::new();
        }
        let Some(pair) = groups.get_mut(id as usize) else {
            return Vec::new();
        };
        let season = &mut pair[usize::from(i >= current)];
        season.damage += damage;
        season.usage += usage;
        season.count += 1;
    }
    let mut result = Vec::with_capacity(teams);
    for (id, [now, before]) in groups.into_iter().enumerate() {
        if now.count + before.count == 0 {
            return Vec::new();
        }
        let damage = change(now.mean(), before.mean());
        let usage = change(now.usage, before.usage);
        let trend = if damage > 5.0 || usage > 10.0 {
            1.0
        } else if damage < -5.0 || usage < -10.0 {
            -1.0
        } else {
            0.0
        };
        result.push([
            id as f64,
            rounded(now.mean()),
            rounded(before.mean()),
            now.usage,
            before.usage,
            now.count as f64,
            before.count as f64,
            rounded(now.mean() - before.mean()),
            rounded(damage),
            now.usage - before.usage,
            rounded(usage),
            trend,
        ]);
    }
    // Stable ties follow current teams, then previous-only teams. Both zeros tie.
    result.sort_by(|a, b| b[8].partial_cmp(&a[8]).unwrap_or(std::cmp::Ordering::Equal));
    result.into_flattened()
}

#[cfg(test)]
mod tests {
    use super::season_trends;

    #[test]
    fn unweighted_means_and_rising_usage_override_falling_damage() {
        let rows = [
            0., 89., 10., 0., 90., 90., 1., 10., 5., 0., 100., 80., 2., 10., 5.,
        ];
        let out = season_trends(&rows, 3, 3);
        let (ranked, _) = out.as_chunks::<12>();
        assert_eq!(ranked[0][0], 1.);
        assert_eq!(
            ranked[1],
            [0., 90., 100., 100., 80., 2., 1., -10., -10., 20., 25., 1.]
        );
        assert_eq!(ranked[2][11], -1.);
    }

    #[test]
    fn ranks_rounded_ties_stably_but_classifies_before_rounding() {
        let rows = [0., 105., 11., 1., 105.1, 11., 0., 100., 10., 1., 100., 10.];
        let out = season_trends(&rows, 2, 2);
        assert_eq!([out[0], out[11], out[12], out[23]], [0., 0., 1., 1.]);
    }

    #[test]
    fn rejects_incomplete_or_invalid_batches() {
        assert!(season_trends(&[0., 1.], 1, 1).is_empty());
        assert!(season_trends(&[1., 1., 1.], 1, 1).is_empty());
        assert!(season_trends(&[0., 1., 1.], 2, 1).is_empty());
    }
}
