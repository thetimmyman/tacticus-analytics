//! Min-cost max-flow raid assignment solver core.
//!
//! Pure-Rust implementation with exact behavioral and JSON-schema parity to the
//! TypeScript `@tacticus/solver-core` package, plus optional `wasm-bindgen`
//! exports behind the `wasm` Cargo feature.

pub mod achievements;
pub mod as_of;
pub mod atlas;
pub mod awards;
pub mod boss_actuals;
pub mod boss_hourly;
pub mod capability;
pub mod coverage;
pub mod economy;
pub mod encounter;
pub mod encounter_reliability;
pub mod flow;
pub mod guild_analysis;
pub mod guild_performance;
pub mod herald;
pub mod historical;
pub mod lineup;
pub mod lineup_comparison;
pub mod officer;
pub mod optimizer;
pub mod optimizer_groups;
pub mod planner;
pub mod player_history;
pub mod progression;
pub mod projection;
pub mod recap;
pub mod replay;
pub mod roster;
pub mod roster_gaps;
pub mod roster_prefixes;
pub mod rotation;
pub mod saved_history;
pub mod saved_stage;
pub mod season_trends;
pub mod seasonal;
pub mod session;
pub mod stages;
pub mod stamina;
pub mod strength;
pub mod swaps;
pub mod target_history;
pub mod token_performance;
pub mod war;
pub mod war_activity;
pub mod war_team;
pub mod weekly;
pub mod zone_captures;

use std::cmp::Ordering;
use std::collections::{BTreeMap, HashMap};

use serde::{Deserialize, Serialize, Serializer};

pub use flow::{Edge, MinCostFlow, MinCostFlowResult};

const MAX_SAFE_INT_F64: f64 = 9_007_199_254_740_991.0;

fn serialize_js_number<S>(value: &f64, serializer: S) -> Result<S::Ok, S::Error>
where
    S: Serializer,
{
    if value.is_finite()
        && value.fract() == 0.0
        && *value >= -MAX_SAFE_INT_F64
        && *value <= MAX_SAFE_INT_F64
    {
        serializer.serialize_i64(*value as i64)
    } else {
        serializer.serialize_f64(*value)
    }
}

fn serialize_opt_js_number<S>(value: &Option<f64>, serializer: S) -> Result<S::Ok, S::Error>
where
    S: Serializer,
{
    match value {
        Some(v) => serialize_js_number(v, serializer),
        None => serializer.serialize_none(),
    }
}

/// Normalize a numeric capacity using the TypeScript rule `Math.max(0, Math.trunc(value))`,
/// clamping NaN and negative values to `0` and saturating large values at `i64::MAX`.
fn trunc_non_negative_cap(value: f64) -> i64 {
    if value.is_nan() || value <= 0.0 {
        0
    } else if value >= i64::MAX as f64 {
        i64::MAX
    } else {
        value.trunc() as i64
    }
}

fn normalize_non_negative_f64(value: f64) -> f64 {
    if value.is_finite() && value > 0.0 {
        value
    } else {
        0.0
    }
}

/// Total-order key for boss `priority_rank` matching JavaScript `Map` + numeric sort:
/// non-finite values default to `0.0` (`Number.isFinite(rank) ? rank : 0`) and `-0.0`
/// collapses to `+0.0`.
#[derive(Debug, Clone, Copy)]
struct PriorityRankKey(f64);

impl PriorityRankKey {
    fn from_rank(rank: f64) -> Self {
        let normalized = if rank.is_finite() && rank != 0.0 {
            rank
        } else {
            0.0
        };
        Self(normalized)
    }
}

impl PartialEq for PriorityRankKey {
    fn eq(&self, other: &Self) -> bool {
        self.0.to_bits() == other.0.to_bits()
    }
}

impl Eq for PriorityRankKey {}

impl PartialOrd for PriorityRankKey {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for PriorityRankKey {
    fn cmp(&self, other: &Self) -> Ordering {
        self.0.total_cmp(&other.0)
    }
}

/// Score matrix: `scores[player_id][boss_id]`.
///
/// A missing entry or explicit `None` (`null` in JSON) means the player is
/// ineligible for that boss (no edge). An explicit `Some(0.0)` is eligible as a
/// zero-preference last-resort edge.
pub type ScoreMatrix = BTreeMap<String, BTreeMap<String, Option<f64>>>;

/// Player input to the raid assignment solver.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverPlayer {
    pub id: String,
    pub name: String,
    #[serde(serialize_with = "serialize_js_number")]
    pub max_tokens: f64,
}

/// Boss input to the raid assignment solver.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverBoss {
    pub id: String,
    pub name: String,
    pub level: String,
    pub is_prime: bool,
    #[serde(serialize_with = "serialize_js_number")]
    pub required_tokens: f64,
    #[serde(serialize_with = "serialize_js_number")]
    pub min_tokens: f64,
    #[serde(serialize_with = "serialize_js_number")]
    pub max_tokens: f64,
    #[serde(serialize_with = "serialize_js_number")]
    pub priority_rank: f64,
    /// Optional per-(player, boss) token cap. Without it, min-cost max-flow can
    /// route one player's entire budget onto a single boss.
    #[serde(
        default,
        skip_serializing_if = "Option::is_none",
        serialize_with = "serialize_opt_js_number"
    )]
    pub max_tokens_per_player: Option<f64>,
}

/// Full input payload for [`solve_raid_assignments`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverInputs {
    pub players: Vec<SolverPlayer>,
    pub bosses: Vec<SolverBoss>,
    #[serde(default)]
    pub scores: ScoreMatrix,
}

/// A single player-to-boss token assignment.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverAssignment {
    pub player_id: String,
    pub boss_id: String,
    pub tokens: i64,
    pub score: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning: Option<String>,
}

/// Alias matching the TypeScript `Assignment` interface name.
pub type Assignment = SolverAssignment;

/// Per-boss coverage summary in [`SolverResult`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverCoverage {
    #[serde(serialize_with = "serialize_js_number")]
    pub required: f64,
    pub assigned: i64,
    #[serde(serialize_with = "serialize_js_number")]
    pub gap: f64,
    pub percentage: f64,
}

/// Output of [`solve_raid_assignments`].
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SolverResult {
    pub assignments: Vec<SolverAssignment>,
    pub total_tokens_assigned: i64,
    pub total_score: f64,
    pub coverage: BTreeMap<String, SolverCoverage>,
}

/// Output of a single [`run_flow`] pass.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FlowRunResult {
    pub assignments: Vec<SolverAssignment>,
    pub total_flow: i64,
    pub total_cost: f64,
    pub player_usage: Vec<i64>,
    pub boss_usage: Vec<i64>,
}

struct EdgeRef {
    player_index: usize,
    boss_index: usize,
    edge_index: usize,
}

fn lookup_score(scores: &ScoreMatrix, player_id: &str, boss_id: &str) -> Option<f64> {
    scores
        .get(player_id)
        .and_then(|boss_scores| boss_scores.get(boss_id))
        .and_then(|opt| *opt)
}

/// Run a single min-cost max-flow pass for `players` and `bosses` using the
/// provided per-player and per-boss token capacities.
///
/// Capacities and token limits are normalized with `Math.max(0, Math.trunc(x))`
/// to match the TypeScript solver semantics.
pub fn run_flow(
    players: &[SolverPlayer],
    bosses: &[SolverBoss],
    scores: &ScoreMatrix,
    player_caps: &[f64],
    boss_caps: &[f64],
) -> FlowRunResult {
    let normalized_player_caps: Vec<i64> = player_caps
        .iter()
        .map(|&cap| trunc_non_negative_cap(cap))
        .collect();
    let normalized_boss_caps: Vec<i64> = boss_caps
        .iter()
        .map(|&cap| trunc_non_negative_cap(cap))
        .collect();
    run_flow_normalized(
        players,
        bosses,
        scores,
        &normalized_player_caps,
        &normalized_boss_caps,
    )
}

#[cfg(test)]
mod singleton_tests;

fn edge_capacity(player: &SolverPlayer, boss: &SolverBoss) -> i64 {
    let mut raw_cap = if player.max_tokens.is_nan() || boss.max_tokens.is_nan() {
        0.0
    } else {
        player.max_tokens.min(boss.max_tokens)
    };
    if let Some(per_player_cap) = boss.max_tokens_per_player {
        if per_player_cap > 0.0 {
            raw_cap = raw_cap.min(per_player_cap);
        }
    }
    trunc_non_negative_cap(raw_cap)
}

fn run_flow_normalized(
    players: &[SolverPlayer],
    bosses: &[SolverBoss],
    scores: &ScoreMatrix,
    player_caps: &[i64],
    boss_caps: &[i64],
) -> FlowRunResult {
    if let [boss] = bosses {
        let demand = boss_caps.first().copied().unwrap_or(0).max(0);
        if let Some(result) = singleton_flow(players, boss, scores, player_caps, demand) {
            return result;
        }
    }
    run_graph(players, bosses, scores, player_caps, boss_caps)
}

// With one boss every augmentation exhausts a player, their edge, or demand.
// Scan in vertex order each time: epsilon comparisons are not transitive.
fn singleton_flow(
    players: &[SolverPlayer],
    boss: &SolverBoss,
    scores: &ScoreMatrix,
    player_caps: &[i64],
    demand: i64,
) -> Option<FlowRunResult> {
    let candidates: Vec<_> = players
        .iter()
        .zip(player_caps)
        .enumerate()
        .filter_map(|(index, (player, &cap))| {
            let available = cap.min(edge_capacity(player, boss));
            if available <= 0 {
                return None;
            }
            let score = normalize_non_negative_f64(lookup_score(scores, &player.id, &boss.id)?);
            Some((index, available, score))
        })
        .collect();
    let mut player_usage = vec![0; players.len()];
    let mut remaining = demand;
    let mut total_cost = 0.0;
    let mut previous = f64::INFINITY;
    while remaining > 0 {
        let mut best = None;
        let mut distance = f64::INFINITY;
        for &(index, available, score) in &candidates {
            if player_usage[index] == 0 && -score + flow::COST_EPSILON < distance {
                best = Some((index, available, score));
                distance = -score;
            }
        }
        let Some((index, available, score)) = best else {
            break;
        };
        // Reverse paths via previously used players cost prior_score - score.
        // If a near tie inverts that order, defer to residual relaxation.
        if score > previous {
            return None;
        }
        previous = score;
        let tokens = available.min(remaining);
        player_usage[index] = tokens;
        remaining -= tokens;
        total_cost += tokens as f64 * distance;
    }

    let mut assignments = Vec::new();
    for (index, _, score) in candidates {
        let tokens = player_usage[index];
        if tokens > 0 {
            assignments.push(SolverAssignment {
                player_id: players[index].id.clone(),
                boss_id: boss.id.clone(),
                tokens,
                score,
                reasoning: None,
            });
        }
    }
    Some(FlowRunResult {
        assignments,
        total_flow: demand - remaining,
        total_cost,
        player_usage,
        boss_usage: vec![demand - remaining],
    })
}

fn run_graph(
    players: &[SolverPlayer],
    bosses: &[SolverBoss],
    scores: &ScoreMatrix,
    player_caps: &[i64],
    boss_caps: &[i64],
) -> FlowRunResult {
    let node_count = 2 + players.len() + bosses.len();
    let source = 0usize;
    let player_offset = 1usize;
    let boss_offset = player_offset + players.len();
    let sink = boss_offset + bosses.len();

    let mut flow = MinCostFlow::new(node_count);
    let mut edge_refs: Vec<EdgeRef> = Vec::new();
    let mut total_supply: i64 = 0;
    let mut total_demand: i64 = 0;

    for player_index in 0..players.len() {
        let cap = player_caps.get(player_index).copied().unwrap_or(0).max(0);
        if cap > 0 {
            flow.add_edge(source, player_offset + player_index, cap, 0.0);
            total_supply = total_supply.saturating_add(cap);
        }
    }

    for boss_index in 0..bosses.len() {
        let cap = boss_caps.get(boss_index).copied().unwrap_or(0).max(0);
        if cap > 0 {
            flow.add_edge(boss_offset + boss_index, sink, cap, 0.0);
            total_demand = total_demand.saturating_add(cap);
        }
    }

    for (player_index, player) in players.iter().enumerate() {
        let Some(player_scores) = scores.get(&player.id) else {
            continue;
        };
        let player_node = player_offset + player_index;
        for (boss_index, boss) in bosses.iter().enumerate() {
            let boss_node = boss_offset + boss_index;
            let Some(raw_score) = player_scores.get(&boss.id).and_then(|opt| *opt) else {
                continue;
            };
            let score = normalize_non_negative_f64(raw_score);
            let capacity = edge_capacity(player, boss);
            if capacity <= 0 {
                continue;
            }
            let edge_cost = if score == 0.0 { 0.0 } else { -score };
            let edge_index = flow.add_edge(player_node, boss_node, capacity, edge_cost);
            edge_refs.push(EdgeRef {
                player_index,
                boss_index,
                edge_index,
            });
        }
    }

    let target_flow = total_demand.min(total_supply);

    let result = flow.min_cost_max_flow(source, sink, target_flow);
    let graph = flow.graph();

    let mut assignments: Vec<SolverAssignment> = Vec::new();
    let mut player_usage = vec![0i64; players.len()];
    let mut boss_usage = vec![0i64; bosses.len()];

    for edge_ref in edge_refs {
        let player_node = player_offset + edge_ref.player_index;
        let Some(edge) = graph
            .get(player_node)
            .and_then(|edges| edges.get(edge_ref.edge_index))
        else {
            continue;
        };
        let used = edge.original_cap - edge.cap;
        if used > 0 {
            let player = &players[edge_ref.player_index];
            let boss = &bosses[edge_ref.boss_index];
            let score = lookup_score(scores, &player.id, &boss.id)
                .map(normalize_non_negative_f64)
                .unwrap_or(0.0);
            assignments.push(SolverAssignment {
                player_id: player.id.clone(),
                boss_id: boss.id.clone(),
                tokens: used,
                score,
                reasoning: None,
            });
            player_usage[edge_ref.player_index] =
                player_usage[edge_ref.player_index].saturating_add(used);
            boss_usage[edge_ref.boss_index] = boss_usage[edge_ref.boss_index].saturating_add(used);
        }
    }

    FlowRunResult {
        assignments,
        total_flow: result.flow,
        total_cost: result.cost,
        player_usage,
        boss_usage,
    }
}

/// Merge duplicate `(player_id, boss_id)` assignments by summing their tokens,
/// preserving first-seen insertion order (matching JS `Map` iteration order).
pub fn merge_assignments(assignments: &[SolverAssignment]) -> Vec<SolverAssignment> {
    let mut merged: Vec<SolverAssignment> = Vec::with_capacity(assignments.len());
    let mut index_by_key: HashMap<(&str, &str), usize> = HashMap::with_capacity(assignments.len());

    for entry in assignments {
        let key = (entry.player_id.as_str(), entry.boss_id.as_str());
        if let Some(&idx) = index_by_key.get(&key) {
            merged[idx].tokens = merged[idx].tokens.saturating_add(entry.tokens);
        } else {
            let idx = merged.len();
            index_by_key.insert(key, idx);
            merged.push(entry.clone());
        }
    }

    merged
}

/// Solve raid token assignments across boss priority tiers in ascending
/// `priority_rank` order.
pub fn solve_raid_assignments(inputs: &SolverInputs) -> SolverResult {
    solve_with_flow(inputs, run_flow_normalized)
}

fn solve_with_flow(
    inputs: &SolverInputs,
    run_tier: impl Fn(&[SolverPlayer], &[SolverBoss], &ScoreMatrix, &[i64], &[i64]) -> FlowRunResult,
) -> SolverResult {
    if inputs.players.is_empty() || inputs.bosses.is_empty() {
        return SolverResult {
            assignments: Vec::new(),
            total_tokens_assigned: 0,
            total_score: 0.0,
            coverage: BTreeMap::new(),
        };
    }

    let mut remaining_player_caps: Vec<i64> = inputs
        .players
        .iter()
        .map(|player| trunc_non_negative_cap(player.max_tokens))
        .collect();

    let mut bosses_by_priority: BTreeMap<PriorityRankKey, Vec<SolverBoss>> = BTreeMap::new();
    for boss in &inputs.bosses {
        bosses_by_priority
            .entry(PriorityRankKey::from_rank(boss.priority_rank))
            .or_default()
            .push(boss.clone());
    }

    let mut assignments: Vec<SolverAssignment> = Vec::new();

    for tier_bosses in bosses_by_priority.values() {
        if tier_bosses.is_empty() {
            continue;
        }

        let tier_target_caps: Vec<i64> = tier_bosses
            .iter()
            .map(|boss| {
                let desired = if boss.required_tokens.is_nan() || boss.min_tokens.is_nan() {
                    0.0
                } else {
                    boss.required_tokens.max(boss.min_tokens)
                };
                trunc_non_negative_cap(desired)
            })
            .collect();

        let tier_demand: i64 = tier_target_caps
            .iter()
            .fold(0i64, |acc, &c| acc.saturating_add(c.max(0)));
        let tier_supply: i64 = remaining_player_caps
            .iter()
            .fold(0i64, |acc, &c| acc.saturating_add(c.max(0)));
        if tier_demand <= 0 || tier_supply <= 0 {
            continue;
        }

        let first_run = run_tier(
            &inputs.players,
            tier_bosses,
            &inputs.scores,
            &remaining_player_caps,
            &tier_target_caps,
        );
        assignments.extend(first_run.assignments);
        for (cap, &used) in remaining_player_caps
            .iter_mut()
            .zip(first_run.player_usage.iter())
        {
            *cap = cap.saturating_sub(used).max(0);
        }
    }

    let merged_assignments = merge_assignments(&assignments);

    let total_score: f64 = merged_assignments
        .iter()
        .fold(0.0, |sum, entry| sum + entry.score * (entry.tokens as f64));
    let total_tokens_assigned: i64 = merged_assignments
        .iter()
        .fold(0i64, |acc, entry| acc.saturating_add(entry.tokens));

    let mut assigned_by_boss: HashMap<&str, i64> = HashMap::new();
    for entry in &merged_assignments {
        let total = assigned_by_boss.entry(entry.boss_id.as_str()).or_insert(0);
        *total = total.saturating_add(entry.tokens);
    }

    let mut coverage: BTreeMap<String, SolverCoverage> = BTreeMap::new();
    for boss in &inputs.bosses {
        let assigned = assigned_by_boss.get(boss.id.as_str()).copied().unwrap_or(0);
        let required = normalize_non_negative_f64(boss.required_tokens);
        let raw_gap = required - (assigned as f64);
        let gap = if raw_gap > 0.0 { raw_gap } else { 0.0 };
        let percentage = if required > 0.0 {
            ((assigned as f64) / required) * 100.0
        } else {
            0.0
        };
        coverage.insert(
            boss.id.clone(),
            SolverCoverage {
                required,
                assigned,
                gap,
                percentage,
            },
        );
    }

    SolverResult {
        assignments: merged_assignments,
        total_tokens_assigned,
        total_score,
        coverage,
    }
}

/// Alias matching the TypeScript `solveAssignments` function name.
pub fn solve_assignments(inputs: &SolverInputs) -> SolverResult {
    solve_raid_assignments(inputs)
}

/// Return reserved tokens in strong-player order. Each damage row is one hard
/// stage, including repeats. Invalid inputs yield no reservation vector.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn reserve_strong_tokens(budgets: &[f64], stage_damage: &[f64], fraction: f64) -> Vec<f64> {
    let players = budgets.len();
    if players == 0
        || !stage_damage.len().is_multiple_of(players)
        || !(0.0..=1.0).contains(&fraction)
        || budgets
            .iter()
            .any(|n| !(0.0..=MAX_SAFE_INT_F64).contains(n) || n.fract() != 0.0)
        || stage_damage.iter().any(|n| !n.is_finite())
    {
        return Vec::new();
    }

    let mut reserved = vec![0.0; players];
    if stage_damage.is_empty() || fraction == 0.0 {
        return reserved;
    }
    let stages = stage_damage.chunks_exact(players);
    let per_stage = (players as f64 * fraction / stages.len() as f64).ceil() as usize;
    let mut ranked: Vec<_> = (0..players).collect();
    for damage in stages {
        // Break ties by input index, never by a previous stage's ranking.
        ranked.sort_unstable_by(|&a, &b| {
            damage[b]
                .partial_cmp(&damage[a])
                .unwrap_or(Ordering::Equal)
                .then(a.cmp(&b))
        });
        let mut picks = 0;
        for &i in &ranked {
            if picks >= per_stage {
                break;
            }
            let available = budgets[i] - reserved[i];
            if available > 0.0 {
                reserved[i] += (budgets[i] * fraction).ceil().min(available);
                picks += 1;
            }
        }
    }
    reserved
}

/// Returns minimum, required, maximum, uncapped model requirement and officer cap.
/// A zero target (and cap) denotes an encounter without an officer target.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn encounter_token_budget(
    avg_damage: f64,
    remaining_hp: f64,
    minimum: f64,
    pessimism: f64,
    max_multiplier: f64,
    officer_target: f64,
) -> Vec<f64> {
    let conservative_damage = avg_damage * pessimism;
    let needed = if conservative_damage > 0.0 {
        (remaining_hp / conservative_damage).ceil()
    } else {
        minimum
    };
    let model_required = minimum.max(needed);
    let cap = if officer_target > 0.0 {
        officer_target.trunc().max(1.0)
    } else {
        0.0
    };
    let maximum = minimum.max(needed * max_multiplier);
    let limit = if cap > 0.0 { cap } else { f64::INFINITY };
    vec![
        minimum.min(limit),
        model_required.min(limit),
        maximum.min(limit),
        model_required,
        cap,
    ]
}

/// One roster-ordered damage row per encounter. Concatenate the scalar budgets
/// in encounter order, or return an empty vector for an unsupported stage.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn stage_encounter_token_budgets(
    damage: &[f64],
    remaining_hp: &[f64],
    officer_targets: &[f64],
    minimum: f64,
    pessimism: f64,
    max_multiplier: f64,
) -> Vec<f64> {
    let encounters = remaining_hp.len();
    if encounters == 0
        || officer_targets.len() != encounters
        || damage.is_empty()
        || !damage.len().is_multiple_of(encounters)
        || !(0.0..=MAX_SAFE_INT_F64).contains(&minimum)
        || minimum.fract() != 0.0
        || !pessimism.is_finite()
        || pessimism <= 0.0
        || !(1.0..=MAX_SAFE_INT_F64).contains(&max_multiplier)
        || max_multiplier.fract() != 0.0
    {
        return Vec::new();
    }

    let mut budgets = Vec::with_capacity(encounters * 5);
    for (i, row) in damage.chunks_exact(damage.len() / encounters).enumerate() {
        let hp = remaining_hp[i];
        let target = officer_targets[i];
        if !hp.is_finite() || hp <= 0.0 || !target.is_finite() || target < 0.0 {
            return Vec::new();
        }
        let mut sum = 0.0;
        let mut count = 0_usize;
        for &value in row {
            if !value.is_finite() {
                return Vec::new();
            }
            if value > 0.0 {
                sum += value;
                count += 1;
            }
        }
        if !sum.is_finite() {
            return Vec::new();
        }
        let mean = sum / count.max(1) as f64;
        budgets.extend(encounter_token_budget(
            mean,
            hp,
            minimum,
            pessimism,
            max_multiplier,
            target,
        ));
    }
    budgets
}

/// Token bank at a projected stage start, after prior allocations and whole regen intervals.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn tokens_at(
    current_tokens: f64,
    allocated_before: f64,
    elapsed_seconds: f64,
    max_tokens: f64,
    regen_seconds: f64,
) -> f64 {
    token_bank(
        current_tokens,
        allocated_before,
        accrued_tokens(elapsed_seconds, regen_seconds),
        max_tokens,
    )
}

fn accrued_tokens(elapsed_seconds: f64, regen_seconds: f64) -> f64 {
    let elapsed = if elapsed_seconds <= 0.0 {
        0.0
    } else {
        elapsed_seconds
    };
    (elapsed / regen_seconds).floor()
}

fn token_bank(
    current_tokens: f64,
    allocated_before: f64,
    regen_accrued: f64,
    max_tokens: f64,
) -> f64 {
    let remaining = current_tokens - allocated_before + regen_accrued;
    if remaining <= 0.0 {
        0.0
    } else if remaining >= max_tokens {
        max_tokens
    } else {
        remaining
    }
}

/// One row per player: available, reserved, current bank, prior allocations.
#[cfg_attr(feature = "wasm", wasm_bindgen::prelude::wasm_bindgen)]
pub fn stage_player_tokens(
    rows: &[f64],
    hard: bool,
    elapsed_seconds: f64,
    max_tokens: f64,
    regen_seconds: f64,
) -> Vec<f64> {
    let (players, remainder) = rows.as_chunks::<4>();
    if !remainder.is_empty() {
        return Vec::new();
    }
    let accrued = accrued_tokens(elapsed_seconds, regen_seconds);
    players
        .iter()
        .map(|row| {
            let available = if hard { row[0] + row[1] } else { row[0] };
            available
                .max(0.0)
                .min(token_bank(row[2], row[3], accrued, max_tokens))
        })
        .collect()
}

/// JSON string entrypoint usable from FFI, CLI, or WASM boundaries.
pub fn solve_raid_assignments_json_str(input_json: &str) -> Result<String, serde_json::Error> {
    let inputs: SolverInputs = serde_json::from_str(input_json)?;
    let result = solve_raid_assignments(&inputs);
    serde_json::to_string(&result)
}

#[cfg(feature = "wasm")]
pub mod wasm {
    use wasm_bindgen::prelude::*;

    /// Solve raid assignments from a camelCase JSON [`crate::SolverInputs`] string,
    /// returning a camelCase JSON [`crate::SolverResult`] string.
    #[wasm_bindgen]
    pub fn solve_raid_assignments_json(input_json: &str) -> Result<String, JsValue> {
        crate::solve_raid_assignments_json_str(input_json)
            .map_err(|err| JsValue::from_str(&err.to_string()))
    }
}
