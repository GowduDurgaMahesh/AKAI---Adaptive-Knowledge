# AKAI Phase 68 — Local project briefs and recovery

Run the native Rust CLI from the repository root on the `integration/nemotron-free` branch. The folder retains its original name. Use Rust and Cargo with the local `rust-core` crate. No model credentials, npm packages, cloud account or third-party crates are required.

## Start a project

```sh
cargo run --manifest-path experiments/phase66/Cargo.toml --locked --offline -- --brief experiments/phase66/examples/study.txt
```

Use [the Study Planner example](examples/study.txt) as a template. For private work, create a UTF-8 file outside the repository and pass its path to `--brief`. Use these fields in order, one per line.

```text
Project: Study Planner
Users: Engineering students
Goal: Organise revision before an exam
Constraint: Keep study records offline on this device
Must: Add a subject => The subject appears in the revision list
Must: Mark a topic complete => The pending topic count decreases by one
```

Supply 1–24 distinct requirements with an observable result for each. The maximum is 512 UTF-8 bytes per value and 64 KiB per input file. Keep real credentials and personal records out of briefs. All text is visible in the terminal.

## Review and recover

The six views cover requirements, a proposed user journey, implementation tasks, manual acceptance criteria, privacy questions and handover. This is a planning tool. It does not generate or test a custom application. The existing BookNest simulation remains separate.

| Command | Effect |
| --- | --- |
| `yes` | Accept the visible section. At handover this ends the session without writing. |
| `edit 2 Mark a topic done => The remaining count drops` | Replace requirement 2 and clear its old note. |
| `note 1 Check offline mode` | Set the note for requirement 1. |
| `save ../study.akai` | Create a plain-text handover at a new path. Use your own private folder. |
| `cancel` | Discard the current session. Existing files stay untouched. |

Edits and notes increment the revision and restart review. Save before the last yes if you want to keep the handover. A save contains project fields, requirements, notes, revision and pending section. No approvals are saved. Each explicit save creates a separate file. Existing files are never overwritten. Files are unencrypted. The experiment ignores .akai and .brief files in Git, but keep sensitive material outside source control.

```sh
cargo run --manifest-path experiments/phase66/Cargo.toml --locked --offline -- --resume ../study.akai
```

After reopening, inspect the recovered text. When prior sections exist, type `confirm` to approve those displayed sections again and continue at the pending section, or `restart` to review from the beginning. The format rejects missing end markers and unexpected fields. It cannot authenticate a file or detect every valid-looking edit. Use only files you trust.

## Verification

The workflow has 13 library tests, five planning tests and five CLI tests. A separate process reopens a saved project and checks that old approvals do not survive. The core has six additional tests.

## BookNest simulation from Phase 67

Phase 67 replaces the Phase 66 LangGraph.js experiment in its original directory. It uses the Rust standard library and the repository’s local `rust-core` crate. The demo and tests need no Node.js, JavaScript runtime, third-party crates, model credentials, cloud service or database. The website and Supabase functions remain separate.

### Run the fictional demo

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

### What runs

The coordinator presents six fixed requirements for review. Design shows the BookNest journey. Coding builds a four-file Rust project in memory. Testing checks six loan decisions and simulates navigation, checkout, returns, conflicting updates and unavailable storage. An approved correction changes one decision and runs the checks again. Privacy screens the fixed files for email-like text. Delivery regenerates the fixture and rechecks it before reporting readiness.

The typed Rust session owns the current approval. The pending ticket is specific to the session, action and revision. Suspending transfers ownership to a single in-memory checkpoint. Resuming consumes that checkpoint. Terminal states release the workflow state. No checkpoint survives a process exit. These local tickets are not network authentication.

### Simulation limits

This simulation tests a native BookNest model, not a browser DOM or live project. The email check covers a fixed regression case and is not a general security audit. The CLI accepts only the four built-in scenarios. The offline build test writes the repaired sample to a fresh temporary directory, compiles and runs it, then removes that directory. The normal simulation never executes supplied source. Simulation tests include rejection at each gate, concurrent duplicate decisions, foreign approvals, cancellation, invalid input and recovery. The shared core has its own six tests.

The previous JavaScript implementation remains in [Phase 66 history](https://github.com/GowduDurgaMahesh/AKAI---Adaptive-Knowledge/tree/9f71635fe85218dc9e084f841b0018e4e959f136/experiments/phase66).
