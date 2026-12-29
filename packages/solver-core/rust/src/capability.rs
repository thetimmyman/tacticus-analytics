//! Roster rows are [present, rank, active, passive]. Requirements replace
//! presence with the hero column. NaN means missing, including for minima.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn playbook_capabilities(
    heroes: &[f64],
    requirements: &[f64],
    ends: &[u32],
    pairs: &[u32],
    width: usize,
) -> Vec<u8> {
    let (heroes, h_tail) = heroes.as_chunks::<4>();
    let (requirements, r_tail) = requirements.as_chunks::<4>();
    let (pairs, p_tail) = pairs.as_chunks::<3>();
    if width == 0
        || !h_tail.is_empty()
        || !r_tail.is_empty()
        || !p_tail.is_empty()
        || !heroes.len().is_multiple_of(width)
        || ends.first() != Some(&0)
        || ends.last().copied() != Some(requirements.len() as u32)
        || !ends.is_sorted()
        || requirements
            .iter()
            .any(|r| r[0].fract() != 0.0 || r[0] < 0.0 || r[0] >= width as f64)
    {
        return vec![];
    }
    let mut scores = Vec::with_capacity(pairs.len());
    for &[member, start, end] in pairs {
        let Some(bounds) = ends.get(start as usize..=end as usize) else {
            return vec![];
        };
        if member as usize >= heroes.len() / width {
            return vec![];
        }
        let base = member as usize * width;
        let mut best = 0;
        for window in bounds.windows(2) {
            let set = &requirements[window[0] as usize..window[1] as usize];
            if set.is_empty() {
                continue;
            }
            let passing = set
                .iter()
                .filter(|req| {
                    let hero = &heroes[base + req[0] as usize];
                    hero[0] == 1.0 && (1..4).all(|i| req[i].is_nan() || hero[i] >= req[i])
                })
                .count();
            best = best.max((passing as f64 / set.len() as f64 * 100.0).round() as u8);
            if best == 100 {
                break;
            }
        }
        scores.push(best);
    }
    scores
}

#[test]
fn zero_requires_data_and_absent_heroes_fail() {
    let n = f64::NAN;
    let heroes = [1., n, 0., n, 0., 0., 0., 0.];
    let req = [0., 0., n, n, 0., n, 0., n, 1., n, n, n];
    assert_eq!(
        playbook_capabilities(&heroes, &req, &[0, 0, 3], &[0, 0, 2], 2),
        [33]
    );
    assert!(playbook_capabilities(&heroes, &req, &[0, 3], &[1, 0, 1], 2).is_empty());
}
