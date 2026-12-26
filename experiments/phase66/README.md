# AKAI Phase 70 — Local graphical Rust apps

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

The six views cover requirements, a proposed user journey, implementation tasks, manual acceptance criteria, privacy questions and handover. All briefs support planning. Two tracker templates also support generation. The existing BookNest simulation remains separate.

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

## Generate a graphical app

Choose the Study Planner or Lab Inventory brief. At Handover, use `gui ../study-ui` instead of the final yes. Review the destination, operations and storage description, then type `generate`. The folder must be new. The generator compiles the Rust source and runs six tests before export. Keep the folder outside the repository.

From the generated folder run the following commands.

~~~sh
cargo test --offline
cargo run --offline
~~~

Open the printed address in a browser on the **same computer**. The generated Rust program serves HTML and CSS on 127.0.0.1 using a temporary port. There is no JavaScript, external asset request, remote hosting or login. This single-user tool is intended for a trusted local computer. Other software on the computer may reach the port.

- **Overview** shows totals and the last five additions.
- **Records** opens individual entries. Search appears when included in the brief. Available actions follow the selected task or stock features.
- **Settings** switches between Plum, Paper and Ocean. Choose Save locally and confirm to store the records and theme in one unencrypted `records.akai-data` file. Closing a browser tab leaves the Rust process running.
- After a restart, choose Open local copy and confirm to replace the temporary session. An unreadable or incompatible file leaves the current records untouched. The app rejects outdated forms and checks for a changed copy before writing. Use one instance per folder.
- Edit `src/main.rs` for behaviour and `src/ui.css` for styling. Rebuild after edits. The generated .gitignore excludes the data and build files.

### Browser verification

The six generated tests check the Rust data model, rendered controls, stale forms, theme selection, restore and save conflicts. They run without a browser. Separate Chromium checks during Phase 70 exercised the Study Planner at 360 pixels and Lab Inventory at 1366 pixels. Both checks added a record, changed its state, selected Paper then Ocean, saved, restarted the local program and reopened the copy. The inventory check also rejected an excessive issue and searched by part of the item name.

## Generate a terminal app

Start the Study Planner example above or use the [Lab Inventory brief](examples/inventory.txt). Keep the output directory outside your source checkout. The example below assumes a writable parent directory.

~~~sh
cargo run --offline --locked --manifest-path experiments/phase66/Cargo.toml -- --brief experiments/phase66/examples/inventory.txt
~~~

1. Review each of the first five sections. Enter `yes` for each section you accept.
2. At Handover, enter `build ../lab-inventory` instead of `yes`. A normal yes finishes planning without generating files.
3. Read the proposed command list and destination. Enter `generate` to approve that specific export. The CLI uses rustc to compile the fixed template and execute its three built-in tests in a temporary directory. It creates the output folder only after the tests pass. Nothing is deployed.
4. Open the new folder. Edit `src/main.rs` and use the following commands there.

~~~sh
cargo test --offline
cargo run --offline
~~~

For example, enter `add Cables`, `receive 1 7`, `issue 1 3` and `find cab`. The resulting quantity should be four. Type `quit` to exit. Records are held in memory and disappear on exit. Each app supports up to 500 unique names of at most 120 UTF-8 bytes each.

### Scope and correction

The generator matches each feature **and** its expected result against one of the following pairs. ASCII case is ignored. The title is escaped as Rust string data. The user, goal, constraints and notes are for human review only. Check those constraints before confirming. Arbitrary prose, web interfaces and application storage are outside this generator.

| Supported Must line | Command |
| --- | --- |
| Add a subject => The subject appears in the revision list | add NAME |
| Mark a topic complete => The pending topic count decreases by one | done ID |
| Reopen a topic => The topic returns to the pending list | reopen ID |
| Add an item => The item starts with zero units | add NAME |
| Receive stock => The item quantity increases | receive ID N |
| Issue stock => The item quantity cannot fall below zero | issue ID N |
| Find items => Matching names appear in the list | find TEXT |

Choose either tasks or stock. Search is optional for either. The task tracker uses one flat list for subjects and topics. All terminal apps include list, help and quit. Mixed or unknown requirements stop export. For a missing prerequisite, such as issuing stock without receiving it, the CLI proposes the required rows. Type `repair` to add them in memory, increment the revision and restart review. Save the revised brief explicitly if needed. Compiler errors or failed tests stop export. The generator never edits an existing application. A filesystem failure during export can leave a partial directory. Use a fresh destination on retry.

## Verification

The workflow has 13 library tests, five planning tests, five CLI tests and eight generation tests. A separate process reopens a saved project and checks that old approvals do not survive. The core has six additional tests.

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

This simulation tests a native BookNest model, not a browser DOM or live project. The email check covers a fixed regression case and is not a general security audit. BookNest demo mode accepts only the four built-in scenarios. The offline build test writes the repaired sample to a fresh temporary directory, compiles and runs it, then removes that directory. The normal simulation never executes supplied source. Simulation tests include rejection at each gate, concurrent duplicate decisions, foreign approvals, cancellation, invalid input and recovery. The shared core has its own six tests.

The previous JavaScript implementation remains in [Phase 66 history](https://github.com/GowduDurgaMahesh/AKAI---Adaptive-Knowledge/tree/9f71635fe85218dc9e084f841b0018e4e959f136/experiments/phase66).
