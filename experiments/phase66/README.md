# AKAI Phase 67 — Native Rust workflow

Phase 67 replaces the Phase 66 LangGraph.js experiment in its original directory. It uses the Rust standard library and the repository’s local `rust-core` crate. The demo and tests need no Node.js, JavaScript runtime, third-party crates, model credentials, cloud service or database. The website and Supabase functions remain separate.

## Run locally

Use a checkout of the `integration/nemotron-free` branch with Rust and Cargo installed. The commands below run from the **repository root**. Tested on Linux with Rust 1.100.1.

```sh
cargo test --manifest-path rust-core/Cargo.toml --locked --offline
cargo test --manifest-path experiments/phase66/Cargo.toml --locked --offline
cargo run --manifest-path experiments/phase66/Cargo.toml --locked --offline -- broken
```

The last command starts the interactive simulation. Type `yes` or `no` at each prompt. Use `pause` and then press Enter to resume in the same process. Use `cancel` or close the program to discard the run. No approval carries over to the next prompt.

For an automated example with simulated approvals, use the following command.

```sh
cargo run --manifest-path experiments/phase66/Cargo.toml --release --locked --offline -- --demo broken
```

| Fixture | Expected result |
| --- | --- |
| clean | Ready on revision 1 after 27 checks |
| broken | Correct one checkout rule with approval, rebuild and pass on revision 2 |
| repeat | Stop on revision 2 after the same error recurs |
| privacy | Stop before delivery when a fictional email appears in the source |

Exit codes are 0 for a completed, cancelled or declined run, 1 for blocked checks or a runtime error, and 2 for incorrect arguments. Ready means eligible in this dry run. No archive, project or message is published.

## What runs

The coordinator presents six fixed requirements for review. Design shows the BookNest journey. Coding builds a four-file Rust project in memory. Testing checks six loan decisions and simulates navigation, checkout, returns, conflicting updates and unavailable storage. An approved correction changes one decision and runs the checks again. Privacy screens the fixed files for email-like text. Delivery regenerates the fixture and rechecks it before reporting readiness.

The typed Rust session owns the current approval. The pending ticket is specific to the session, action and revision. Suspending transfers ownership to a single in-memory checkpoint. Resuming consumes that checkpoint. Terminal states release the workflow state. No checkpoint survives a process exit. These local tickets are not network authentication.

## Scope and verification

This simulation tests a native BookNest model, not a browser DOM or live project. The email check covers a fixed regression case and is not a general security audit. The CLI accepts only the four built-in scenarios. The offline build test writes the repaired sample to a fresh temporary directory, compiles and runs it, then removes that directory. The normal simulation never executes supplied source. The 13 library tests and three CLI tests include rejection at each gate, concurrent duplicate decisions, foreign approvals, cancellation, invalid input and recovery. The shared core has its own six tests.

The previous JavaScript implementation remains in [Phase 66 history](https://github.com/GowduDurgaMahesh/AKAI---Adaptive-Knowledge/tree/9f71635fe85218dc9e084f841b0018e4e959f136/experiments/phase66).
