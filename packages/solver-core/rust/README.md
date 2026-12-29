# `solver-core` (Rust / WASM)

Pure-Rust implementation of the `@tacticus/solver-core` min-cost max-flow raid
assignment solver with exact behavioral, tie-breaking, and camelCase JSON-schema
parity to `packages/solver-core/src/solver.ts`.

## Layout

- `src/flow.rs` — `MinCostFlow` residual network with Bellman-Ford shortest augmenting paths (`1e-9` epsilon, deterministic `(node, edge)` tie-breaking).
- `src/lib.rs` — `run_flow`, `merge_assignments`, `solve_raid_assignments` (and `solve_assignments` alias), serde JSON types, and optional `wasm-bindgen` bindings under `--features wasm`.
- `tests/solver_tests.rs` — unit and integration test suite covering all TypeScript solver edge cases.
- `examples/parity_cli.rs` — stdin/stdout JSON CLI (`--batch`, `--bench <N>`) for cross-language parity checks and benchmarking.

## Native Build & Test

```bash
cargo test
cargo clippy --all-targets -- -D warnings
```

## WASM Build

The hosted and saved-queue planners load the optional Node.js bundle on the
first planning request. Start Next.js from the app root and keep the generated
`solver_core.js` and `solver_core_bg.wasm` together under
`packages/solver-core/rust/pkg/` there. The TypeScript implementation handles
planning if the bundle is absent or fails to load. Restart the server after
adding or replacing the bundle.

The production image builds both files from the committed Cargo.lock and
checks token regeneration as the runtime user. To export the same bundle
and run the parity check from the app root, use

```bash
docker buildx build -f docker/Dockerfile.prod --target solver-wasm \
  --output type=local,dest=packages/solver-core/rust/pkg .
node packages/solver-core/scripts/wasm-parity.mjs
```

For a local build without Docker, match the CLI to the locked crate version.

```bash
(
  set -euo pipefail
  cd packages/solver-core/rust
  rustup target add wasm32-unknown-unknown
  cargo build --locked --target wasm32-unknown-unknown --features wasm --release
  WB_VER="$(cargo metadata --locked --format-version 1 --features wasm | node -e '
    const fs = require("node:fs");
    const meta = JSON.parse(fs.readFileSync(0, "utf8"));
    const pkg = meta.packages.find((p) => p.name === "wasm-bindgen");
    if (!pkg) process.exit(1);
    process.stdout.write(pkg.version);
  ')"
  cargo install --locked wasm-bindgen-cli --version "${WB_VER}"
  wasm-bindgen --target nodejs --out-dir pkg \
    target/wasm32-unknown-unknown/release/solver_core.wasm
)
node packages/solver-core/scripts/wasm-parity.mjs
```

The backward pass calls `reserve_strong_tokens` once per eligible plan. It takes
strong players' total budgets and hard-stage damage as two `Float64Array` values,
plus the reservation fraction. Each damage row follows player order, and repeated
stages keep their place. The result gives reserved tokens in the same player
order. The planner validates the full vector before moving tokens. It keeps the
TypeScript pass for duplicate IDs, unsupported inputs, missing exports, traps
and invalid results.

For each live stage with physical caps enabled, `stage_player_tokens` takes a
flat `Float64Array` in roster order. Each row holds available tokens, reserved
tokens, current tokens and prior allocations. Rust computes regeneration once,
includes reservations only on hard stages and caps each nonnegative budget
at the projected bank. Missing exports, traps or invalid results send the
whole stage through the existing scalar `tokensAt` path.

The planner estimates each player once per active encounter. Missing scores
stay absent from the solver. For `stage_encounter_token_budgets`, they become
zeros in a flat `Float64Array` with one full roster row per encounter (main,
then active primes). Two more arrays carry remaining HP and officer targets
(zero means uncapped). Rust averages positive damage in player order and
returns five values per row from `encounter_token_budget`. A missing export,
trap, unsupported input or invalid row sends the entire stage through the
scalar WASM or TypeScript calculation.

The parity script checks all five token exports using the generated bundle,
including hand-calculated stage budgets and an independent reservation model.
The main solver entrypoint accepts camelCase JSON and returns the same format.

```ts
solve_raid_assignments_json(inputJson: string): string
```

The input represents `SolverInputs` and the result represents `SolverResult`.

## Lineup ownership

Both exports take lineup offsets, local unit indices, unit-major ownership
flags and a member count. Officer comparisons use `lineup_missing` for individual
cells. Roster development calls `lineup_summary` once, including machines.
It returns two u32 words per lineup in input order (complete roster count,
minimum missing units on any one roster). Collective coverage stays separate.
With no readable rosters the caller skips the batch and keeps the minimum null.
Invalid batches return an empty array. Missing or invalid exports fall back to
TypeScript without requesting a matrix.

## Damage and roster batches

The hosted unified planner and desktop saved queue await the existing Node
initializer before building the damage model. Callers can also run synchronously
without loading WASM.

- TypeScript normalizes keys, assigns dense indices in insertion order and
  computes recency once per accepted hit. With positive half-life, N hits use
  N calls to `Math.pow` instead of 3N. Neither path creates three sample objects
  per hit. One `aggregate_damage` call takes rows of damage, weight, player-target
  index, player index and guild-target index. Rust sums in input order and returns
  mean/count pairs. Zero weights still count.
- One `classify_players` call takes a roster-by-stage matrix with zero for
  missing damage. Rust averages positive entries and returns stable descending
  triples of roster index, mean and tier (0 developing, 1 mid, 2 strong).
  TypeScript keeps names, repeated stage display keys and last-ranked duplicate
  ID tiers, returning players in roster order.

Each input buffer is capped at one million doubles (200,000 history records
or one million roster-stage cells). Larger inputs and missing exports use
TypeScript without packing. Traps or invalid replies discard the whole batch
and replay the packed values. The parity script checks the generated exports
directly. These operation counts do not measure end-to-end latency or copy costs.

## Season token history

Season generation and roster strategy await the optional Node solver once before
damage modeling. For each snapshot, `replay_tokens` takes unsigned 32-bit
offsets into whole Unix seconds, an optional season start and the snapshot
second. Rust sorts each range, anchors at the earlier of season start and first
hit, and returns bank and next-tick seconds. A zero delay means no reported
tick. TypeScript supplies the full interval below cap and keeps snapshot
milliseconds, date parsing, bomb handling and display logic.

The adapter falls back to `getTokenAvailability` for missing exports, invalid
input, more than 10,000 ranges or 200,000 hits, traps or malformed replies.
Roster projections share the request's season index across guilds and swaps,
copying each initial bank before simulation. The synthetic swap regression
covers six projections and ten player states with one batch and one hit.
