//! Season simulation for alternative guild rosters or one detailed plan.
//! The caller assigns player indices in locale order and resolves damage once.
use crate::session::SpendWindow;
use serde::Deserialize;

#[derive(Deserialize)]
struct Player {
    available: usize,
    next: Option<i64>,
    spent: usize,
    damage: Vec<[f64; 3]>,
    // Compact scenario input. Legacy calls pass preordered events instead.
    sessions: Option<Vec<i64>>,
}

#[derive(Deserialize)]
struct Season {
    players: Vec<Player>,
    groups: Vec<Vec<usize>>,
    events: Vec<(i64, usize, i64)>,
    hp: Vec<[f64; 3]>,
    // First pass and repeating sequence. Target zero means missing template.
    edges: Vec<[Option<(usize, bool)>; 2]>,
    start: i64,
    end: i64,
    tick: i64,
    max: usize,
    cap: usize,
    mult: f64,
    looping: bool,
}

#[derive(Clone, Copy)]
struct Stamina {
    at: i64,
    available: usize,
    next: Option<i64>,
    spent: usize,
}

impl Stamina {
    fn advance(&mut self, season: &Season, to: i64) -> i64 {
        let mut time = self.at;
        self.at = to;
        while self.available < season.max {
            let tick = self.next.unwrap_or(time + season.tick).max(time);
            if tick > to {
                self.next = Some(tick);
                return 0;
            }
            time = tick;
            self.available += 1;
            self.next = None;
        }
        self.next = None;
        (to - time) / season.tick
    }

    fn spend(&mut self, season: &Season, count: usize) {
        if count > 0 && self.available == season.max {
            self.next = Some(self.at + season.tick);
        }
        self.available -= count;
        self.spent += count;
    }

    fn required(&self, season: &Season, next: i64, window: Option<SpendWindow>) -> usize {
        if let Some(w) = window {
            // Imported clocks may be delayed by more than one period.
            if self
                .next
                .is_none_or(|t| t <= self.at.saturating_add(season.tick))
            {
                let extra = self.next.is_some_and(|t| t <= w.cutoff);
                let hold = (w.hold - i64::from(extra)).max(0) as usize;
                return self.available.saturating_sub(hold);
            }
        }
        for count in 0..self.available {
            let mut trial = *self;
            trial.spend(season, count);
            if trial.advance(season, next) == 0 {
                return count;
            }
        }
        self.available
    }
}

#[derive(Default)]
struct Raid {
    stage: usize,
    hp: [f64; 3],
    clears: usize,
    wraps: usize,
    tokens: usize,
    held: usize,
    waste: i64,
    applied: f64,
    expected: f64,
    overkill: f64,
}

impl Raid {
    fn advance(&mut self, season: &Season) -> Option<()> {
        // Snapshot plus unique templates equals the full planner's per-call guard.
        for _ in 0..season.hp.len() {
            if self.hp.iter().any(|&h| h > 0.) {
                break;
            }
            let phase = usize::from(season.looping || self.wraps > 0);
            let (next, wrap) = season.edges.get(self.stage)?[phase]?;
            if next == 0 {
                break;
            }
            self.hp = *season.hp.get(next)?;
            self.stage = next;
            self.clears += 1;
            self.wraps += usize::from(wrap);
        }
        Some(())
    }

    fn session(
        &mut self,
        season: &Season,
        state: &mut Stamina,
        player: &Player,
        next: i64,
        window: Option<SpendWindow>,
        mut trace: Option<&mut [f64; 18]>,
    ) -> Option<()> {
        let available = state.available;
        let required = state.required(season, next, window);
        if let Some(row) = trace.as_deref_mut() {
            row[0] = available as f64;
            if required == available && available > 0 {
                let mut trial = *state;
                trial.spend(season, available);
                row[2] = f64::from(trial.advance(season, next) > 0);
            }
        }
        // Failed required attempts never increase the optional allowance.
        for (budget, mult, mandatory) in [
            (required, 0., true),
            (available - required, season.mult, false),
        ] {
            for _ in 0..budget {
                self.advance(season)?;
                // Only the detailed planner reports missing targets before the cap check.
                if trace.is_none() && state.spent >= season.cap {
                    break;
                }
                let damage = player.damage.get(self.stage)?;
                let Some(id) = (0..3)
                    .find(|&i| self.hp[i] > 0. && damage[i] > 0. && self.hp[i] >= damage[i] * mult)
                else {
                    if mandatory {
                        if let Some(row) = trace.as_deref_mut() {
                            row[2] += 2.;
                        }
                    }
                    break;
                };
                if state.spent >= season.cap {
                    break;
                }
                let applied = self.hp[id].min(damage[id]);
                if let Some(row) = trace.as_deref_mut() {
                    let hit = available - state.available;
                    row[1] += 1.;
                    row[3..]
                        .as_chunks_mut::<5>()
                        .0
                        .get_mut(hit)?
                        .copy_from_slice(&[
                            self.stage as f64,
                            self.wraps as f64,
                            id as f64,
                            damage[id],
                            applied,
                        ]);
                }
                self.hp[id] -= applied;
                self.applied += applied;
                self.expected += damage[id];
                self.overkill += damage[id] - applied;
                self.tokens += 1;
                state.spend(season, 1);
            }
        }
        self.held += state.available;
        self.advance(season)
    }
}

impl Season {
    fn windows(&self, groups: usize) -> Vec<SpendWindow> {
        if groups < 2
            || self.events.len() < 16
            || self.events.iter().any(|&(at, _, next)| at < 0 || next < at)
        {
            return vec![];
        }
        self.events
            .iter()
            .map(|&(at, _, next)| SpendWindow::new(at, next, self.tick, self.max))
            .collect()
    }

    #[cfg(test)]
    fn project(&self, group: &[usize]) -> Option<[f64; 9]> {
        self.project_group(group, &[])
    }

    fn project_group(&self, group: &[usize], windows: &[SpendWindow]) -> Option<[f64; 9]> {
        let raid = self.simulate(group, windows, None, None)?;
        Some(Self::summary(&raid))
    }

    fn summary(raid: &Raid) -> [f64; 9] {
        [
            raid.tokens as f64,
            raid.held as f64,
            raid.waste as f64,
            raid.clears as f64,
            raid.wraps as f64,
            raid.stage as f64,
            raid.applied,
            raid.expected,
            raid.overkill,
        ]
    }

    fn simulate(
        &self,
        group: &[usize],
        windows: &[SpendWindow],
        mut trace: Option<&mut [[f64; 18]]>,
        mut contributions: Option<&mut [[f64; 3]]>,
    ) -> Option<Raid> {
        let full = trace.is_some() || contributions.is_some();
        let mut states = vec![None; self.players.len()];
        for &id in group {
            let player = self.players.get(id)?;
            if full && states[id].is_some() {
                return None;
            }
            states[id] = Some(Stamina {
                at: self.start,
                available: player.available.min(self.max),
                next: player.next,
                spent: player.spent.min(self.cap),
            });
        }
        let mut raid = Raid {
            hp: *self.hp.first()?,
            ..Raid::default()
        };
        raid.advance(self)?;
        for (index, &(at, id, next)) in self.events.iter().enumerate() {
            let Some(state) = states.get_mut(id)? else {
                continue;
            };
            if at < state.at || next < at || next > self.end {
                return None;
            }
            raid.waste += state.advance(self, at);
            // Reuse the detailed attack order without allocating a season trace.
            let mut scratch = [0.; 18];
            raid.session(
                self,
                state,
                &self.players[id],
                next,
                windows.get(index).copied(),
                if contributions.is_some() {
                    Some(&mut scratch)
                } else {
                    trace.as_deref_mut().map(|rows| &mut rows[index])
                },
            )?;
            if let Some(rows) = contributions.as_deref_mut() {
                let totals = rows.get_mut(id)?;
                totals[0] += scratch[1];
                for hit in scratch[3..]
                    .as_chunks::<5>()
                    .0
                    .iter()
                    .take(scratch[1] as usize)
                {
                    totals[1] += hit[4];
                    totals[2] += hit[3];
                }
            }
            // Missing templates and degenerate ladders need the original planner's warnings.
            if full && raid.hp.iter().all(|&hp| hp <= 0.) {
                return None;
            }
        }
        for state in states.iter_mut().flatten() {
            raid.waste += state.advance(self, self.end);
        }
        Some(raid)
    }

    fn trace(&self) -> Option<Vec<f64>> {
        let [group] = self.groups.as_slice() else {
            return None;
        };
        if self.max != 3
            || self.tick <= 0
            || self.events.is_empty()
            || self.end < self.start
            || group.len() != self.players.len()
            || self.events.len() > 200_000
        {
            return None;
        }
        // Final state followed by available, spent, warning bits and up to three attacks.
        let mut out = vec![0.; 8 + self.events.len() * 18];
        let rows = out[8..].as_chunks_mut::<18>().0;
        let raid = self.simulate(group, &[], Some(rows), None)?;
        out[..5].copy_from_slice(&[
            raid.stage as f64,
            raid.wraps as f64,
            raid.clears as f64,
            raid.waste as f64,
            raid.overkill,
        ]);
        out[5..8].copy_from_slice(&raid.hp);
        Some(out)
    }
}

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_projection(input: &str) -> Vec<f64> {
    serde_json::from_str::<Vec<Season>>(input)
        .ok()
        .and_then(|seasons| projection(&seasons))
        .unwrap_or_default()
}

// All seasons share one locale-ordered player index. Emit season summaries
// followed by unrounded [tokens, applied, expected] per player.
fn projection(seasons: &[Season]) -> Option<Vec<f64>> {
    let count = seasons.first()?.players.len();
    if seasons.len() > 5 || count > 1024 {
        return None;
    }
    let mut totals = vec![[0.; 3]; count];
    let mut result = Vec::with_capacity(9 * seasons.len() + 3 * count);
    let mut budget = 200_000usize;
    for season in seasons {
        let [group] = season.groups.as_slice() else {
            return None;
        };
        budget = budget.checked_sub(season.events.len())?;
        if group.len() != count
            || season.players.len() != count
            || season.max != 3
            || season.tick <= 0
            || season.end < season.start
        {
            return None;
        }
        let raid = season.simulate(group, &[], None, Some(&mut totals))?;
        result.extend(Season::summary(&raid));
    }
    result.extend(totals.into_iter().flatten());
    Some(result)
}

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn season_trace(input: &str) -> Vec<f64> {
    serde_json::from_str::<Season>(input)
        .ok()
        .and_then(|s| s.trace())
        .unwrap_or_default()
}

#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_summaries(input: &str) -> Vec<f64> {
    let Ok(season) = serde_json::from_str::<Season>(input) else {
        return vec![];
    };
    if season.tick <= 0 || season.max == 0 || season.max > 100 || season.end < season.start {
        return vec![];
    }
    let mut result = Vec::with_capacity(season.groups.len() * 9);
    let windows = season.windows(season.groups.len());
    for group in &season.groups {
        let Some(row) = season.project_group(group, &windows) else {
            return vec![];
        };
        result.extend(row);
    }
    result
}

// A request has one guild, up to five seasons and 12 * 12 optimizer trials.
// Only the baseline and an optional explicit swap need member contributions.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn roster_scenarios(input: &str, full: usize) -> Vec<f64> {
    serde_json::from_str::<Vec<Season>>(input)
        .ok()
        .and_then(|seasons| scenarios(seasons, full))
        .unwrap_or_default()
}

fn scenarios(mut seasons: Vec<Season>, full: usize) -> Option<Vec<f64>> {
    let first = seasons.first_mut()?;
    let count = first.players.len();
    let groups = std::mem::take(&mut first.groups);
    if !(1..=1024).contains(&count)
        || seasons.len() > 5
        || !(1..=2).contains(&full)
        || !(2..=144 + full).contains(&groups.len())
    {
        return None;
    }
    for group in &groups {
        let mut seen = vec![false; count];
        for &id in group {
            if std::mem::replace(seen.get_mut(id)?, true) {
                return None;
            }
        }
    }
    let mut totals = vec![vec![[0.; 3]; count]; full];
    let mut result = Vec::with_capacity(9 * groups.len() * seasons.len() + 3 * full * count);
    let mut budget = 200_000usize;
    for mut season in seasons {
        if season.players.len() != count
            || !season.groups.is_empty()
            || !season.events.is_empty()
            || season.max != 3
            || season.tick != 43_200_000
            || season.cap != 28
            || season.start < 0
            || season.end > 8_640_000_000_000_000
            || season.end < season.start
            || season.mult < 0.
            || season.edges.len() != season.hp.len()
            || season.hp.iter().flatten().any(|&hp| hp < 0.)
            || season
                .edges
                .iter()
                .flatten()
                .flatten()
                .any(|&(stage, _)| stage >= season.hp.len())
        {
            return None;
        }
        for (id, player) in season.players.iter_mut().enumerate() {
            let times = player.sessions.take()?;
            budget = budget.checked_sub(times.len())?;
            if player.available > season.max
                || player.damage.len() != season.hp.len()
                || player.damage.iter().flatten().any(|&d| d < 0.)
            {
                return None;
            }
            for at in times {
                if at < season.start || at >= season.end {
                    return None;
                }
                season.events.push((at, id, season.end));
            }
        }
        // Stable ties retain player index order, including duplicate instants.
        // Each player's next session is independent of roster membership.
        season.events.sort_by_key(|event| event.0);
        let mut next = vec![season.end; count];
        for (at, id, until) in season.events.iter_mut().rev() {
            *until = std::mem::replace(&mut next[*id], *at);
        }
        let windows = season.windows(groups.len());
        for (i, group) in groups.iter().enumerate() {
            let contributions = totals.get_mut(i).map(Vec::as_mut_slice);
            let raid = season.simulate(group, &windows, None, contributions)?;
            result.extend(Season::summary(&raid));
        }
    }
    result.extend(totals.into_iter().flatten().flatten());
    Some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    fn fixture() -> Season {
        Season {
            start: 0,
            end: 40,
            tick: 10,
            max: 3,
            cap: 3,
            mult: 1.25,
            looping: false,
            players: vec![Player {
                sessions: None,
                available: 3,
                next: None,
                spent: 0,
                damage: vec![[10., 0., 8.], [10.; 3]],
            }],
            groups: vec![vec![0]],
            events: vec![(0, 0, 40)],
            hp: vec![[5., 0., 8.], [10., 0., 0.]],
            edges: vec![[Some((1, true)); 2]; 2],
        }
    }
    #[test]
    fn contributions_keep_fractional_hits_across_seasons() {
        let mut first = fixture();
        first.hp[0][0] = 5.25;
        let mut second = fixture();
        second.hp[0][0] = 5.25;
        let rows = projection(&[first, second]).unwrap();
        assert_eq!(&rows[..9], &[3., 0., 1., 2., 2., 1., 23.25, 28., 4.75]);
        assert_eq!(&rows[18..], &[6., 46.5, 56.]);
        let mut invalid = fixture();
        invalid.events[0].1 = 1;
        assert!(projection(&[fixture(), invalid]).is_none());
        assert!(roster_projection("[]").is_empty());
    }

    fn scheduled() -> Season {
        let mut s = fixture();
        s.tick = 43_200_000;
        s.end = 3 * s.tick;
        s.cap = 28;
        s.hp[0][0] = 5.25;
        s.events.clear();
        s.groups = vec![vec![1, 0], vec![1], vec![0]];
        s.players[0].sessions = Some(vec![s.tick, 0, 0]);
        s.players.push(Player {
            available: 1,
            next: Some(s.tick / 2),
            spent: 27,
            damage: vec![[5.5, 0., 0.], [3.25; 3]],
            sessions: Some(vec![0, s.tick / 2]),
        });
        s
    }

    #[test]
    fn scenarios_share_successors_but_not_banks_or_damage_totals() {
        let mut reference = scheduled();
        let tick = reference.tick;
        reference.events = vec![
            (0, 0, 0),
            (0, 0, tick),
            (0, 1, tick / 2),
            (tick / 2, 1, reference.end),
            (tick, 0, reference.end),
        ];
        let mut expected = Vec::new();
        let mut totals = [[[0.; 3]; 2]; 2];
        for hp in [5.25, 11.75] {
            reference.hp[0][0] = hp;
            for (i, group) in reference.groups.iter().enumerate() {
                let rows = totals.get_mut(i).map(|rows| rows.as_mut_slice());
                let raid = reference.simulate(group, &[], None, rows).unwrap();
                expected.extend(Season::summary(&raid));
            }
        }
        assert_eq!(totals[1][0], [0.; 3]);
        assert_eq!(totals[1][1][0], 2.);
        expected.extend(totals.into_iter().flatten().flatten());
        let mut second = scheduled();
        second.groups.clear();
        second.hp[0][0] = 11.75;
        assert_eq!(scenarios(vec![scheduled(), second], 2), Some(expected));
    }

    #[test]
    fn scenarios_reject_ambiguous_or_out_of_window_inputs_as_a_unit() {
        assert!(roster_scenarios("[]", 1).is_empty());
        assert!(scenarios(vec![scheduled()], 3).is_none());
        assert!(scenarios(vec![scheduled(), scheduled()], 1).is_none());
        for invalid in [vec![1, 1], vec![2]] {
            let mut s = scheduled();
            s.groups[2] = invalid;
            assert!(scenarios(vec![s], 1).is_none());
        }
        for sessions in [None, Some(vec![-1]), Some(vec![3 * 43_200_000])] {
            let mut s = scheduled();
            s.players[1].sessions = sessions;
            assert!(scenarios(vec![s], 1).is_none());
        }
    }

    #[test]
    fn full_plan_records_primes_wraps_and_warning_order() {
        let mut s = fixture();
        let out = s.trace().unwrap();
        assert_eq!(&out[..8], &[1., 2., 2., 1., 5., 10., 0., 0.]);
        assert_eq!(&out[8..11], &[3., 3., 1.]);
        assert_eq!(
            out[11..].as_chunks::<5>().0,
            &[
                [0., 0., 0., 10., 5.],
                [0., 0., 2., 8., 8.],
                [1., 1., 0., 10., 10.]
            ]
        );
        s.players[0].damage.fill([0.; 3]);
        assert_eq!(&s.trace().unwrap()[8..11], &[3., 0., 3.]);
        s.hp.fill([0.; 3]);
        assert!(s.trace().is_none());
        assert!(season_trace("{}").is_empty());
    }
    #[test]
    fn shared_windows_match_trials_across_regen_phases() {
        let s = fixture();
        for available in 0..=s.max {
            for phase in 1..=12 {
                let state = Stamina {
                    at: 0,
                    available,
                    next: (available < s.max).then_some(phase),
                    spent: 0,
                };
                for end in 0..=50 {
                    let w = SpendWindow::new(0, end, s.tick, s.max);
                    assert_eq!(
                        state.required(&s, end, Some(w)),
                        state.required(&s, end, None)
                    );
                }
            }
        }
    }
    #[test]
    fn required_prime_and_last_clear_at_cap() {
        let s = fixture();
        assert_eq!(
            s.project(&[0]),
            Some([3., 0., 1., 2., 2., 1., 23., 28., 5.])
        );
        assert_eq!(s.project(&[]), Some([0.; 9]));
    }
    #[test]
    fn optional_prime_at_threshold_and_partial_regen() {
        let mut s = fixture();
        s.hp[0][2] = 10.;
        s.end = 9;
        s.events = vec![(0, 0, 9)];
        assert_eq!(s.project(&[0]), Some([1., 2., 0., 0., 0., 0., 8., 8., 0.]));
        s.players[0].available = 0;
        s.players[0].next = Some(3);
        s.events = vec![(3, 0, 9)];
        assert_eq!(s.project(&[0]).unwrap()[0], 1.);
    }
    #[test]
    fn zero_guard_restarts_for_each_attempt_and_session() {
        let mut s = fixture();
        s.hp.fill([0.; 3]);
        assert_eq!(s.project(&[0]), Some([0., 3., 4., 6., 6., 1., 0., 0., 0.]));
        s.edges[0][0] = Some((0, false));
        assert_eq!(s.project(&[0]).unwrap()[3], 0.);
        assert!(roster_summaries("{}").is_empty());
    }
}
