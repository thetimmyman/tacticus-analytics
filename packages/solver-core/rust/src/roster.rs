//! Summary-only season simulation for a batch of alternative guild rosters.
//! The caller preorders events with the runtime's locale and resolves damage once.
use crate::session::SpendWindow;
use serde::Deserialize;

#[derive(Deserialize)]
struct Player {
    available: usize,
    next: Option<i64>,
    spent: usize,
    damage: Vec<[f64; 3]>,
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
    ) -> Option<()> {
        let available = state.available;
        let required = state.required(season, next, window);
        // Failed required attempts never increase the optional allowance.
        for (budget, mult) in [(required, 0.), (available - required, season.mult)] {
            for _ in 0..budget {
                self.advance(season)?;
                if state.spent >= season.cap {
                    break;
                }
                let damage = player.damage.get(self.stage)?;
                let Some(id) = (0..3)
                    .find(|&i| self.hp[i] > 0. && damage[i] > 0. && self.hp[i] >= damage[i] * mult)
                else {
                    break;
                };
                let applied = self.hp[id].min(damage[id]);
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
    fn windows(&self) -> Vec<SpendWindow> {
        if self.groups.len() < 2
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
        let mut states = vec![None; self.players.len()];
        for &id in group {
            let player = self.players.get(id)?;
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
            raid.session(
                self,
                state,
                &self.players[id],
                next,
                windows.get(index).copied(),
            )?;
        }
        for state in states.iter_mut().flatten() {
            raid.waste += state.advance(self, self.end);
        }
        // Keep unrounded totals for JS Math.round and per-season efficiency.
        Some([
            raid.tokens as f64,
            raid.held as f64,
            raid.waste as f64,
            raid.clears as f64,
            raid.wraps as f64,
            raid.stage as f64,
            raid.applied,
            raid.expected,
            raid.overkill,
        ])
    }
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
    let windows = season.windows();
    for group in &season.groups {
        let Some(row) = season.project_group(group, &windows) else {
            return vec![];
        };
        result.extend(row);
    }
    result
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
