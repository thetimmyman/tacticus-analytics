//! Min-cost max-flow network solver using Bellman-Ford shortest augmenting paths.
//!
//! Matches the exact graph layout, epsilon (`1e-9`), and deterministic tie-breaking
//! order of the TypeScript `MinCostFlow` implementation.

pub(crate) const COST_EPSILON: f64 = 1e-9;

/// Directed edge in the residual flow network.
#[derive(Debug, Clone, PartialEq)]
pub struct Edge {
    pub to: usize,
    pub rev: usize,
    pub cap: i64,
    pub cost: f64,
    pub original_cap: i64,
}

/// Result of running [`MinCostFlow::min_cost_max_flow`].
#[derive(Debug, Clone, PartialEq)]
pub struct MinCostFlowResult {
    pub flow: i64,
    pub cost: f64,
}

/// Residual-graph min-cost max-flow solver.
#[derive(Debug, Clone)]
pub struct MinCostFlow {
    graph: Vec<Vec<Edge>>,
}

impl MinCostFlow {
    /// Create a new flow network with `node_count` vertices (`0..node_count`).
    pub fn new(node_count: usize) -> Self {
        #[cfg(test)]
        NETWORKS.set(NETWORKS.get() + 1);
        Self {
            graph: vec![Vec::new(); node_count],
        }
    }

    /// Add a directed edge `from -> to` with capacity `cap` and per-unit `cost`,
    /// along with its zero-capacity reverse residual edge.
    ///
    /// Returns the index of the forward edge inside `graph[from]`.
    ///
    /// # Panics
    /// Panics if `from` or `to` is out of bounds (`>= node_count`).
    pub fn add_edge(&mut self, from: usize, to: usize, cap: i64, cost: f64) -> usize {
        let node_count = self.graph.len();
        assert!(
            from < node_count && to < node_count,
            "Invalid min-cost-flow edge {from}->{to} (node_count={node_count})"
        );

        let rev_index = self.graph[to].len();
        let fwd_index = self.graph[from].len();

        self.graph[from].push(Edge {
            to,
            rev: rev_index,
            cap,
            cost,
            original_cap: cap,
        });
        self.graph[to].push(Edge {
            to: from,
            rev: fwd_index,
            cap: 0,
            cost: -cost,
            original_cap: 0,
        });

        fwd_index
    }

    /// Borrow the underlying adjacency list (residual graph).
    pub fn graph(&self) -> &[Vec<Edge>] {
        &self.graph
    }

    /// Push up to `max_flow` units from `source` to `sink` at minimum total cost.
    pub fn min_cost_max_flow(
        &mut self,
        source: usize,
        sink: usize,
        max_flow: i64,
    ) -> MinCostFlowResult {
        let node_count = self.graph.len();
        if node_count == 0 || max_flow <= 0 || source >= node_count || sink >= node_count {
            return MinCostFlowResult { flow: 0, cost: 0.0 };
        }

        let mut flow: i64 = 0;
        let mut cost: f64 = 0.0;

        let mut dist = vec![f64::INFINITY; node_count];
        let mut prev_node = vec![usize::MAX; node_count];
        let mut prev_edge = vec![usize::MAX; node_count];

        while flow < max_flow {
            dist.fill(f64::INFINITY);
            prev_node.fill(usize::MAX);
            prev_edge.fill(usize::MAX);

            dist[source] = 0.0;
            let mut updated = true;

            for _ in 0..node_count {
                if !updated {
                    break;
                }
                updated = false;

                for v in 0..node_count {
                    let dv = dist[v];
                    if !dv.is_finite() {
                        continue;
                    }
                    for (e_idx, edge) in self.graph[v].iter().enumerate() {
                        if edge.cap <= 0 {
                            continue;
                        }
                        let next_dist = dv + edge.cost;
                        if next_dist + COST_EPSILON < dist[edge.to] {
                            dist[edge.to] = next_dist;
                            prev_node[edge.to] = v;
                            prev_edge[edge.to] = e_idx;
                            updated = true;
                        }
                    }
                }
            }

            if !dist[sink].is_finite() {
                break;
            }

            let mut add_flow = max_flow - flow;
            let mut v = sink;
            while v != source {
                let pv = prev_node[v];
                let pe = prev_edge[v];
                let edge = &self.graph[pv][pe];
                if edge.cap < add_flow {
                    add_flow = edge.cap;
                }
                v = pv;
            }

            flow += add_flow;
            cost += (add_flow as f64) * dist[sink];

            let mut v = sink;
            while v != source {
                let pv = prev_node[v];
                let pe = prev_edge[v];
                let rev = self.graph[pv][pe].rev;
                self.graph[pv][pe].cap -= add_flow;
                self.graph[v][rev].cap += add_flow;
                v = pv;
            }
        }

        MinCostFlowResult { flow, cost }
    }
}

#[cfg(test)]
thread_local! {
    pub(crate) static NETWORKS: std::cell::Cell<usize> = const { std::cell::Cell::new(0) };
}
