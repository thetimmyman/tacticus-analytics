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
                    hero[0] == 1.0 && gate_failure(hero, req) == 0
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

// Missing and low values alternate in rank, active, passive order.
fn gate_failure(hero: &[f64; 4], req: &[f64; 4]) -> u32 {
    for i in 1..4 {
        if !req[i].is_nan() {
            if hero[i].is_nan() {
                return 2 * i as u32;
            }
            if hero[i] < req[i] {
                return 2 * i as u32 + 1;
            }
        }
    }
    0
}

fn reason(hero: &[f64; 4], req: &[f64; 4], global: bool) -> u32 {
    if hero[0] == 0. {
        return 1;
    }
    if global && hero[0] == 2. {
        let level = |x: f64| if x.is_nan() { 0. } else { x };
        if hero[2].is_nan() {
            return 8;
        }
        if hero[2] < level(req[2]).max(level(req[3])) {
            return 9;
        }
        return 0;
    }
    gate_failure(hero, req)
}

/// Member-major targets: passing, missing, rounded percent, then one code
/// per requirement. Presence 2 marks a machine, special only for global gates.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn member_gaps(
    heroes: &[f64],
    gates: &[f64],
    ends: &[u32],
    width: usize,
    global: bool,
) -> Vec<u32> {
    let (heroes, tail) = heroes.as_chunks::<4>();
    let (gates, extra) = gates.as_chunks::<4>();
    if width == 0
        || !tail.is_empty()
        || !extra.is_empty()
        || !heroes.len().is_multiple_of(width)
        || ends.first() != Some(&0)
        || ends.last().copied() != Some(gates.len() as u32)
        || !ends.is_sorted()
        || gates
            .iter()
            .any(|g| g[0].fract() != 0. || g[0] < 0. || g[0] >= width as f64)
    {
        return vec![];
    }
    let size = (heroes.len() / width).saturating_mul(gates.len() + 3 * (ends.len() - 1));
    if size > 1_000_000 {
        return vec![];
    }
    let mut out = Vec::with_capacity(size);
    for roster in heroes.chunks_exact(width) {
        for pair in ends.windows(2) {
            let group = &gates[pair[0] as usize..pair[1] as usize];
            let start = out.len();
            out.extend([0, 0, 0]);
            for gate in group {
                let code = reason(&roster[gate[0] as usize], gate, global);
                if code < 2 {
                    out[start + code as usize] += 1;
                }
                out.push(code);
            }
            if !group.is_empty() {
                out[start + 2] = (out[start] as f64 / group.len() as f64 * 100.).round() as u32;
            }
        }
    }
    out
}

#[test]
fn member_details_preserve_priority_and_machine_rules() {
    let n = f64::NAN;
    let heroes = [1., 0., n, 2., 2., n, 3., 3., 0., 0., 0., 0.];
    let gates = [0., 1., 3., n, 0., 0., 0., n, 1., 1., 2., 4., 2., n, n, n];
    assert_eq!(
        member_gaps(&heroes, &gates, &[0, 4], 3, false),
        [0, 1, 0, 3, 4, 2, 1]
    );
    assert_eq!(
        member_gaps(&heroes, &gates, &[0, 4], 3, true),
        [0, 1, 0, 3, 4, 9, 1]
    );
    assert!(member_gaps(&heroes, &gates, &[0, 5], 3, false).is_empty());
    assert!(member_gaps(&heroes, &gates, &[0, 4], 0, false).is_empty());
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
