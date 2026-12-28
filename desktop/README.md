# AKAI Desktop · Beta

One native Rust application for Windows x64. Build a small relational tracker and use it in the same window. The interface uses egui and OpenGL. Tracker editing and the workflow coordinator run offline. Local chat uses a separate Ollama installation and a downloaded model. Optional cloud chat requires internet access and an OpenRouter key.

## Build from a brief

Start a **New project → Blank project**. Choose **Project chat → Build from brief**. Select an installed local model or the free cloud route. Sending requests a plan and a design. AKAI may request one corrected design after failed validation. Each cloud request checks pricing. The process stops on an unavailable route. It sends the brief, selected public guide excerpts bundled with AKAI, the model's plan and any correction feedback. Earlier chats, saved records and research notes stay out. Keep prompts free of credentials.

AKAI parses tables, links, bounds and calculations, probes fictional records and shows a proposal. **Apply proposal to empty project** leaves approval with you. Review the Coordinator goal, compare the design with the requested behavior and run the delivery checks. A valid proposal can miss requirements. No model can authorize handover. **Draft Rust program** is separate. It requests one source draft with tests. Review the text yourself. AKAI never automatically executes arbitrary model code.

In **Task knowledge**, the bundled guide works offline. **Public Rust reference** chooses one of four fixed Rust Book chapters. Fetching contacts GitHub for the displayed chapter. AKAI ranks passages locally. Only add relevant excerpts. They stay temporary unless you select a decision for handover. The lookup cannot explore arbitrary websites.

## Windows saves

New Windows project saves, automatic recovery copies and new generated tracker snapshots use Windows user-level DPAPI. Keep access to your original Windows account and device. The existing .json names are retained for compatibility. The new Windows file contents are encrypted binary. Older versions of AKAI cannot open them. Older plaintext files are read as before and remain unchanged. The folder name can reveal the project title. A process running as your Windows user can still access your data. Non-Windows builds, source exports, CSV and JSON transfers remain unencrypted. Make private backups and keep transfer files secure.

## Start

Extract the Windows archive and run AKAI.exe. This is an unsigned Windows x64 beta. Windows may warn about an unknown publisher. You can also build from the source below.

1. AKAI opens in Project chat with a blank project. **New chat** stays in this window and resets only the current provider’s conversation. Confirm before clearing temporary messages. Your project stays open.
2. Use **Recent projects** on the left to preview a saved version. Workspace tools are on the right. On narrow windows, select **Projects** or **Workspace** to switch sides. Choose **New project** for Study planner, BookNest, Stockroom or a blank project. Rename it in the project box.
3. Select Build table. The first field is a unique text label. Add text, nonnegative whole numbers, checkboxes or links to earlier tables. Create parent records first. Links survive renames and block deletion of referenced records.
4. Use Add record and Apply. Search covers display values in the selected table.
5. Choose **Save a copy** to create a permanent local version. Select **Project history** to reopen it or enable optional recovery.

## Requirements and delivery

Local editing, lending and saving work without Cargo. Final handover and source export require a successful offline Cargo test of the current generated tracker, a review of every brief item, confirmation of any planned manual test, privacy approval and final approval. Missing build tools or cached dependencies will block delivery. Save a draft if the build cannot run. Previously saved handovers remain historical records.

Use one requirement per line or separate them with semicolons. In Testing, confirm each item only after observing the expected behavior. The checkboxes record your judgment. The compiler tests and synthetic records cannot establish that arbitrary natural-language requests were fulfilled. Editing, reopening or retesting clears confirmations.

### Reproduce the library challenge

1. Select **New project**, then **BookNest**. Enter “Library with student registration, borrowing, returns and overdue calculations” in Coordinator and prepare the plan.
2. In Design, select **Add lending tables and rules**. Review Students and Loans. This action preserves existing BookNest rows. It can also set up a blank project. Conflicting tables block the operation. English lending keywords trigger this suggestion and can misinterpret unrelated requests.
3. Add a shelf, a uniquely named book per copy and a student with a unique ID. Enter a loan with a unique ID, the book, the student and a due date such as 2028-02-29. Leave Returned unchecked. An active second loan for the same copy must fail. Mark the first returned, then reissue the book. Outstanding days use the UTC date. Returned books display Returned.
4. After editing, approve the design again. Run Cargo in Testing. Check the requirements, complete privacy review and approve delivery. A generated project starts empty.

The privacy check counts possible sensitive values without copying them into its report. It checks some common credential patterns in chat and handover inputs. Expect missed cases and false alarms. Transfer and source exports are plain text. Never paste real credentials into a brief, note or record.

## Beta walkthrough

1. Open **Project check** in the bottom bar. It validates the current data, measures the JSON size and shows the workflow stage, memory and recovery status. Opening the panel requires no network access or disk writes. The size check cannot predict available disk space.
2. Try a fictional assignment. Select **Save verified copy**. AKAI syncs the staged project, reads it back and compares every byte before adding it to history. This also applies to regular saves and new automatic checkpoints. A failed verification leaves the session open. Keep a separate backup in case of later disk damage.
3. Change a record. Open **Project history**, preview the earlier version and check the record count. Save the current project before restoring if you want both versions. Recovery starts off after restore.
4. Review Design, Testing and Security & Privacy before Final Delivery. A reopened project needs fresh approval for source export. A generated tracker is a separate Rust source folder and requires Cargo to compile. The desktop executable itself runs without Cargo.
5. Use fictional data for beta testing. Exported JSON is readable by anyone with file access. Keep the History and Transfers folders private. For a 4 GB laptop, start with offline tracking and leave optional model loading off.

Windows smoke checks still needed on physical hardware include graphics startup, scaling, saving, restoring after restart and closing with unsaved changes.

## Large tables · Phase 89

AKAI and newly generated trackers show 50 records per page. Use First, Previous, Next and Last above the table. Search covers all pages, including linked labels and calculated values. Changing the search starts at the first match. Totals and exports always include the full table. After an edit, search results and totals refresh. Existing standalone trackers keep their original interface.

To repeat the fictional 10,000-row measurement from the source directory, run `cargo test --locked large_tracker_benchmark -- --ignored --nocapture`. This measures headless debug frames. Linux also reports peak test process memory. Results depend on the machine and build.

## File checks and recovery · Phase 88

- In **Project history**, preview a version and review its record counts. AKAI rereads the selected file before restoring. If it disappears, changes project contents or becomes unreadable, the current project stays open. Preview again to inspect the new contents.
- In newly generated trackers, an unreadable latest snapshot pauses editing. **Preview earlier snapshot** searches for a readable version and shows the number skipped, the source file, table counts and up to three labels per table. **Cancel preview** leaves all files untouched. **Restore as new snapshot** rechecks the selection and saves a separate version. **Reload latest** retries the current data. If no version is readable, keep the files and recover from an independent backup.
- Transfers and generated tracker snapshots write a temporary file and sync it before publishing the final name. Incomplete .part files are ignored. The app checks for redirected AKAI folders and linked files, including Windows reparse points. Keep the storage folders private. These checks do not protect against another process racing file operations or changes made before the first preview.
- Exported files are plain text. Keep an independent backup. Use one instance per tracker. Existing generated applications need a new export to receive these changes. A new export starts in a separate record folder.

## Local CSV and JSON transfers · Phase 87

In AKAI or a newly generated tracker, open a table and select **Import / Export**. The transfer folder is `%USERPROFILE%\AKAI\Transfers` on Windows. Files are unencrypted. All trackers under the same user account share this folder.

1. **Export CSV** or **Export JSON** creates a new timestamped file. Exports include all stored rows, even if search hides some. Calculated columns, internal IDs, chat, project notes and keys are excluded. Linked values use parent labels. The JSON file contains the table name, ordered field names and rows of strings. It is separate from a full project backup.
2. To import, first create matching tables and fields. Import parent tables first. Copy a UTF-8 file into Transfers, choose **Refresh files** and select its name. For CSV, use a comma and the exact stored field names in order. For JSON the table name must also match. Use true or false for checkboxes, nonnegative integers for counts and parent labels for links. Leave optional values empty. For example, the sample Assignments table accepts:

```csv
Name,Subject,Minutes,Submitted
Practice,Machine learning,10,false
```

3. Review the destination, record count and first three records. **Confirm append** uses the validated preview, even if the file changes afterward. Existing records are preserved. Duplicate labels, missing parents, invalid fields and bound violations reject the batch. Cancel discards the preview. In AKAI, imports reset reviews and table undo. Use Save a copy to keep changes unless recovery is enabled. Generated trackers save a new snapshot on confirmation.
4. Each transfer is limited to 2 MB and 10,000 records. The 8 MB project or snapshot limit also applies. Use JSON when CSV export flags a formula-like value. For a full AKAI project including rules, calculations and schema, use Save a copy.

## Navigating the desktop · Phase 86

AKAI and newly exported trackers use the local computer clock. From 06:00 to 17:59 the sidebar is lime with a black selection. From 18:00 to 05:59 the interface uses vintage black and white with a silver selection. The change happens automatically, including while the app is open, without changing your project. Its curved edge ripples briefly when you switch views. A dot marks the current workflow step. You can inspect other workspaces without advancing the project. The six segments above the workspace show your position in the workflow.

- Use the **Projects** and **Workspace** buttons to open or close each side. On compact windows only one side opens at a time. **Ctrl+B** toggles focus mode. History and saving stay in the top bar.
- Press **Ctrl+F** in a table to search stored values, linked labels and calculated results. Select **Clear** to show all rows again. Calculated totals always include all rows.
- Hover over a shortened label or status message for its full text. Select a linked record to go to its parent table.
- The native interface switches to compact spacing on smaller windows. The minimum size is 820 × 560 logical pixels. The layout setting and search are temporary.

## Calculated columns · Phase 85

Open **Project chat → Calculations** to work offline. Try **Insert study example** in the default planner, then **Preview calculation**. You can also choose **Propose calculation** in chat and describe one calculation using exact names. Only the chat messages are sent to your selected provider. Choose **Review calculation** to inspect a reply locally.

```text
Assignments | Pending minutes | copy | Minutes | - | Submitted | false
```

Read each line as table, result name, operation, first number, second number, checkbox and expected checkbox state. Use one line at a time. Here, unchecked assignments contribute their minutes and checked assignments contribute zero. The initial sample totals 65 minutes. An empty optional number shows a dash and counts as missing when needed. Totals cover all records, even while searching.

Use **Approve calculation** to add or replace a read-only column. Select the table and scroll right to see the result. Changes to stored values update the total automatically. In a table with quantity and unit price, for example, use:

```text
Orders | Amount | multiply | Quantity | Unit price | - | true
```

Use add or multiply with two whole-number fields. For copy, use a dash for the second field. Use a dash in place of a checkbox for an unconditional calculation. Each table supports eight calculated columns. Only stored fields in the same table are eligible, preventing dependency cycles. Names containing vertical bars cannot be used in this format. Replace a calculation by reusing its name, or remove it by previewing a line such as `Assignments | Pending minutes | remove`.

Approval clears table undo, prior approvals and test results. Stored records remain unchanged. **Save a copy** retains the formulas. The generated Rust tracker computes results from its own rows and receives no original records. Older versions cannot open projects containing calculations.

## Review Rust validation rules · Phase 84

In **Project chat** choose **Open rule editor** to work offline. For an AI proposal, choose **Propose rule**, describe one table, field and range, send via your selected provider and choose **Review proposed rule**. Project rows and schema are never attached automatically. Any details you type into cloud chat are shared with the provider.

1. In the sample planner, try `Assignments | Minutes | 1..60`. Both endpoints count. Try `Assignments | Minutes | 1..30` to see conflicting records block approval. **Available fields** inserts the selected name pair. Names with a vertical bar cannot be addressed by this format.
2. Choose **Preview Rust rule**. Check the current and proposed limits, conflict count and generated Rust. **Inspect validation code** shows how the exported tracker evaluates the range. This editor accepts a single declarative rule. AKAI generates Rust using validated field indices and numbers. No model-supplied program is compiled or executed.
3. Select **Approve Rust rule** to apply the rule in memory. Record values stay unchanged. Prior approvals, table undo and check results reset. Use **Save a copy** to keep the project, or enable recovery. Return to Design for a fresh review before exporting. Previously exported trackers remain unchanged.
4. To remove a limit, preview and approve `Assignments | Minutes | clear`. Existing required, unique and type checks still apply.

Whole numbers accept limits from 0 through 4294967295. Text counts Unicode scalar values from 1 through 2048, subject to the existing 2048-byte limit. Optional fields can remain blank. Links and checkboxes use their existing checks. Older desktop versions cannot open projects containing these new rules. Save a separate copy before sharing.

## Edit an existing table · Phase 83

Select a table and choose **Edit table**. Rename the table or its fields, change whether non-label text, number and link fields are required, or add one field per change. Existing field types, order and link targets are fixed. The first field stays required and unique. Completed projects need a new review before editing.

1. For a new field, choose a starting value for existing rows. An optional field can start blank. A checkbox starts unchecked. A link must point to a record in an earlier table. These values apply to current rows only.
2. Select **Preview changes**. Check names, requirements, row count and any starting value. Cancel leaves the tracker untouched. **Apply table change** checks the entire project and the 8 MB save limit before replacing the in-memory project. Approvals and tests reset. Record IDs and links are preserved.
3. On that table choose **Undo table change**, review the reversal and select **Confirm undo**. Undo preserves later edits in pre-existing fields. It stops if the earlier rules would reject current data, or if removing the new field would discard changed values or encounter a different set of record IDs.

Only the latest table edit can be reversed this way. Applying another table edit, finishing the handover, switching or restoring projects, or closing AKAI ends the previous undo opportunity. Undo information stays in memory. Use **Save a copy** before editing to keep an independent version across sessions. Optional recovery can save the changed project when enabled.

## Schema preview · Phase 82

Open **Project chat**. Choose **Propose tables**, describe the tracker and send to your selected provider. Then choose **Review proposed tables**. Only chat content goes to the provider. Include existing parent table names in your message if needed. Review names for sensitive information before saving or sharing.

To work without an AI request, choose **Open schema editor** and **Insert BookNest example** in a blank project. You can also type your own proposal.

```text
Shelves | Name:text
Books | Title:text | Shelf:link(Shelves) | Pages:count? | Read:done
```

Each line adds one empty table. Start with a required unique text label. Use text, count for nonnegative whole numbers, done for checkboxes or link(Parent) for an existing or earlier table. A trailing ? makes a field optional except the label and checkboxes. Use letters, digits, spaces, underscores and hyphens in names up to 96 bytes. Limit proposals to 8,192 bytes, 16 fields per table and 32 tables total including existing tables. Remove any Markdown fences or explanatory lines.

**Validate and preview** checks the entire batch. Review field rules and link targets, then choose **Apply new tables**, **Edit proposal** or **Cancel**. Applying adds all tables together, preserves existing data and resets approvals and test results. Save a copy to retain changes, or use optional recovery. Completed handovers must be reopened for a new review before adding tables. Schema text cannot run commands, modify existing tables or populate records.

## Workspace planning · Phase 81

1. Open **Project chat**, select **Draft a six-workspace plan**, describe your tracker and send once using your chosen provider. Review the reply. A complete plan offers **Review plan in Coordinator** when the brief is empty. Importing copies the reply into the project, including any text you later save or checkpoint. Keep secrets out of the brief.
2. Without a model, open an empty **Coordinator** and choose **Insert workspace template**. Fill in the right side of each line. For example:

```text
Goal | Organize BookNest loans
Design | Link each book to a shelf
Coding | Require a book title
Testing | Try saving a blank title and expect rejection
Security | Keep reader names out of exports
Delivery | Provide an empty tracker and list open questions
```

3. Edit the brief and select **Prepare plan**. Use each label once with one vertical bar per line, up to 2,000 characters total. Incomplete or ambiguous replies can still be edited as plain text. Each workspace displays its proposed task. Review your actual tables in Design. The generator uses those tables. Model text cannot run code, edit tables or grant approval.
4. After Cargo passes, confirm the proposed test in Testing only if you performed it and observed the expected result. Check each requirement and continue to Security & Privacy. Reopening a draft, revising it or rerunning the offline build clears confirmation. Previously saved final documents retain their historical text.

## Project chat · Phase 80

**Local Ollama** opens by default. Install [Ollama for Windows](https://ollama.com/download/windows) separately and have a small text model installed before going offline. AKAI does not bundle a model, download weights, start the service or require a key for this mode.

1. Start Ollama. For additional isolation set the Ollama environment variable `OLLAMA_NO_CLOUD=1` and restart Ollama. See the [Ollama local FAQ](https://docs.ollama.com/faq).
2. Open Project chat. Refresh models after starting Ollama or changing installed models. AKAI lists local candidates smallest first. Sizes are disk sizes. A missing model, incompatible metadata or unavailable server stops local chat.
3. Check available RAM and logical CPUs. AKAI selects a recommended model and profile when there is no previous selection. Refresh preserves your choice while the same model remains installed. Click **Use recommended** to apply the current suggestion. Changing models clears local conversation history and keeps the draft.
4. Enter a short question and choose Send to local Ollama. You can use a short response as an empty coordinator draft. Always review the draft before continuing.

| Local profile | Context | Reply limit | Conversation sent | After reply |
| --- | --- | --- | --- | --- |
| Low memory | 1,024 tokens | 192 tokens | Current message only, up to 1,200 characters | Requests immediate unload and uses up to two CPU threads |
| Standard | 4,096 tokens | 768 tokens | Current message and one prior local exchange | Requests a two-minute keep-alive |

Both profiles add AKAI's planning instructions. Settings are requests to Ollama. They do not cap total memory. The app connects only to 127.0.0.1 on port 11434 for local mode, disables proxy discovery and redirects, and checks model metadata before each send. Use a trusted local server. AKAI cannot control a separate service's logging or network behavior.

### How the RAM check works

Windows reports physical memory locally. With 4 GiB or less, only Low memory is allowed. Below 7,680 MiB total RAM, AKAI suggests the smallest eligible candidate. At or above that threshold it prefers the largest candidate within the Standard budget, falling back to the smallest eligible Low memory candidate. File size cannot predict answer quality or establish text support. AKAI verifies text support before sending.

The estimated budget is the file size rounded up to MiB plus 25% rounded up, plus 512 MiB for Low memory or 1,536 MiB for Standard. For example, a 512 MiB file needs 1,152 MiB available in Low memory. This heuristic may overestimate memory for a loaded model or underestimate runtime needs. GPU memory is excluded. If the reading fails, only Low memory with files up to 1 GiB is allowed.

When over budget, close unused apps or select a smaller candidate. The panel rechecks automatically and the worker checks again immediately before sending the prompt. A blocked request preserves the draft. No cloud fallback, downloads or hardware telemetry.

**Cloud Nemotron** is a separate opt-in tab. Switching tabs preserves separate session drafts and histories. A failed request never switches providers. Local and cloud chat are excluded from project saves and recovery. Importing a reply into the brief explicitly makes that text part of the project. Clearing chat does not recall a submitted request.

## Local version history and recovery · Phase 78

**Automatic recovery is off by default.** Open Project history and select **Enable recovery for this session**. AKAI checks the current project immediately and again after five seconds without edits. If recovery is enabled, final delivery also triggers an immediate checkpoint. Applying a record edit makes it eligible for recovery. Unapplied forms, keystrokes within the delay and unsaved temporary notes can be lost after a crash.

- Versions live in %USERPROFILE%\AKAI\History as project.json files protected on Windows. AKAI syncs each staged file before renaming it in a new version folder. A partial write stays out of the history list. Identical automatic copies are skipped. If writing fails, the app disables recovery and displays an error. Fix the issue and re-enable it.
- Use **Preview latest valid** to find the most recent readable version. A warning identifies how many newer files were skipped. **All versions** lets you choose a specific older snapshot. The preview shows the file, project name, record count and restart step. The history group keeps its initial label after renames.
- Preview leaves your open project alone. Restore replaces the working session. Save current and restore preserves unsaved project edits first. Restoring does not overwrite newer versions. A subsequent save creates another version. Previous AKAI-*.json files directly under the AKAI folder also appear here.
- A restored brief resumes in Coordinator. Plans return to Design for fresh approval and testing. A completed version retains one handover for reference. Pending jobs, approvals and export permission never resume. Recovery turns off when switching projects or restoring.
- Files contain the brief, records and any completed handover. Session notes, chat history and keys are excluded. Text explicitly copied into project fields or approved for the handover remains part of that project. Existing versions can retain records you later delete. There is no automatic pruning or cloud sync. Keep the folder private, monitor disk space and maintain a separate backup for disk failure.

## Diagnostics and repair · Phase 77

In Testing, choose **Run local checks** for the lightweight path. AKAI builds a separate fictional dataset from your fields. It checks valid and invalid inputs, duplicate labels, optional blanks and deletion of linked parents. It also checks the current data, JSON round trip and generated schema. This path works without Cargo. The report says Cargo skipped.

If the generated schema is stale, AKAI regenerates that in-memory schema once from the approved tables and reruns the checks. A remaining failure returns to Design. No records or existing exports are edited. The repair is limited to schema drift. Other errors receive troubleshooting guidance.

**Run checks and offline Cargo tests** adds a fresh build. Automatic mode initially runs only local checks. Run the offline build in Testing before privacy approval. The button runs Cargo from your machine with the bundled lockfile, one build job and offline mode. Use a trusted Rust installation and dependency cache. The temporary folder contains the generated schema and labels, fixed source templates and test outputs. The worker runs only the generated project tests, including a headless UI render. It does not launch a desktop window or test an existing export.

- The offline build requires Rust, the appropriate linker, locally cached dependencies and free temporary disk space. It may take a few minutes. AKAI stops waiting after 15 minutes and attempts to stop Cargo and clean up. A forced exit can leave temporary files.
- Once a build fails, review the suggested correction and approve the design again. A successful offline retest is required before that session can continue to privacy review. Edits invalidate in-flight results. Reopening a project begins a fresh review.
- Choose **Copy test report** in Testing or read the result in the final handover. A failure report can be copied from Design. Reports summarize results and omit raw compiler output.

## Generate a native Rust project · Phase 76

To try it, open the sample planner and choose Coordinator. Enter the goal, prepare the plan and approve the tables in Design. In manual mode, select **Generate Rust project** in Coding and **Go to Testing**. Run local checks and offline Cargo tests, verify each requirement, review Security & Privacy and approve the handover. In Final Delivery, select **Export new Rust project**.

- The desktop app writes a new folder under %USERPROFILE%\AKAI\Exports. Every export uses a fresh directory and create-only writes. A conflict stops the export. AKAI has no overwrite mode. If writing fails, an incomplete folder may remain.
- The generator uses the approved tracker schema. It includes project, table and field names. Review labels before sharing. It excludes record values, the brief, decisions, notes, chat and keys. Free-form requests do not become arbitrary executable code.
- Export permission lasts only for the approved session. A saved handover is a historical document. After reopening, keep a copy and start a fresh review before exporting.
- The new folder contains a Cargo manifest and lockfile, native interface, schema, storage logic, tests and build guide. From that folder run `cargo test --locked` then `cargo run --release --locked` with stable Rust and a platform linker. The first build may need a dependency download.
- The generated program runs offline. Its empty tables support add, edit, search, confirmed deletion and linked records. Applied edits write versioned snapshots protected on Windows under the user's AKAI/Records directory. Older snapshots retain deleted values. Use one instance at a time.

To test the generator during development, run `cargo test --locked -- --include-ignored` with dependencies cached. The optional nested build uses only the local Cargo cache. Setting AKAI_TEST_WINDOWS_EXPORT=1 also cross-builds the fictional example when the Windows GNU target and linker are installed.

## Task knowledge · Phase 75

Select **Task knowledge** inside any of the six workspaces before finishing. Local rules suggest checks based on the current brief and field types. For example, linked tables prompt a parent rename and deletion check. Local guidance needs no network. Fetching a public chapter is optional.

1. Enter a source name or reference and paste a short research note. Optional decisions should be short enough for a handover. Select **Add note**. There is room for 24 notes, with up to 2,000 characters each.
2. The panel shows the source line matching the most distinct keywords in the current brief. This is a text match. Verify the advice yourself. URLs are only labels.
3. Check **Include decision and source in handover** for each decision worth retaining. By default nothing is selected. Adding, removing or selecting notes resets design approval. Review the selected text in Security & Privacy and Final Delivery.
4. Approving the handover clears the app's working notes, drafts, chat and session key. The document includes only selected decisions and their source labels from the notes panel. It also contains the original brief, schema and check results. Review these for personal information before sharing.

Notes belong to the active project session. Revising the same brief keeps them available. Switching projects or closing the app drops them. A saved draft never includes this notebook, even when a decision is selected. Save the completed project, enable recovery or copy its document to keep approved decisions. This clears application state, without guaranteeing secure erasure of process memory, external clipboard data, previous files or any prior cloud chat requests.

## Nemotron chat · Phase 73

1. Select Project chat, choose Cloud Nemotron and enter an OpenRouter key in the masked field. Never paste a key into the message box.
2. Ask a question or select Draft a six-workspace plan. For example, ask for a student reading tracker with a shelf, books and a reading status.
3. Send to OpenRouter authorizes a single chat request with your current text and up to three previous visible exchanges. The app checks the public model catalog before sending. OpenRouter and its provider process shared text under their own policies. Keep secrets and personal data out of chat.
4. Review the reply. Use reply as coordinator draft is available for replies up to 2,000 characters when the coordinator is empty. Review or edit the imported text before preparing the plan. The model cannot execute instructions or change tables.
5. Clear cloud chat and key removes the active conversation and credential from the app's chat state. Opening a different project resets chat. This does not recall already submitted requests. Project files exclude the key and chat history. Draft text you explicitly import is part of the project when saved.

The client pins nvidia/nemotron-3.5-lightning:free, requires zero catalog prices, caps prompt, completion, request and image prices at zero and disables provider fallback. Missing pricing, rate limits and unavailable routes stop the request. There are no automatic chat retries. Endpoint availability can change. Model tests use simulated responses.

## Six connected workspaces · Phase 74

Start with the sample planner and select Coordinator. The highlighted step shows where to continue. You can inspect other workspaces without advancing the project. The Go to button returns to the active step.

1. **Coordinator** — Enter a goal and select Prepare plan. The workflow uses the existing tracker schema. Add tables manually with Build table.
2. **Design** — Check names, types, required fields and links against the goal. Approve the design or revise the brief.
3. **Coding** — Select Generate Rust project to prepare the approved schema. Copy Rust schema copies the generated data definitions. The complete project is exported in Final Delivery. Select Go to Testing.
4. **Testing** — Run local checks validates records, links and schema, simulates saving and reopening JSON, and compares regenerated types. A failed check returns to Design. Run the offline Cargo test and verify the brief before continuing.
5. **Security & Privacy** — Review the field-name hints and brief. Inspect actual values yourself. The scan checks labels and counts some possible sensitive values. Accept privacy review or return for changes.
6. **Final Delivery** — Approve handover creates a document with the goal, schema and findings. Copy document copies only the handover. Save a copy writes the entire project including records with Windows account protection on Windows. Nothing is deployed.

Automatic mode generates the types and runs checks after design approval. Both modes require explicit privacy and delivery decisions. The Coding workspace remains available to copy types after generation.

Editing a project clears prior approvals and its active handover. Use Save a copy to checkpoint a draft or preserve a completed handover first. Reopening a plan requires new approvals. Reopened documents are historical records. Copies from Phases 71–77 are supported. Recovery is optional for each session.

## Scope

This is the primary desktop entry point. Earlier web and CLI experiments remain separate. This release covers the tracker builder, editor, local workflow coordinator, local Ollama chat and optional cloud Nemotron chat. Hosted accounts and cloud saves remain separate. Tables have fixed fields after creation. Projects support up to 32 tables, 16 fields per table and 8 MB per saved file. Designed for small datasets.

## Build on Windows

Install stable Rust for x64 Windows and its required linker. From this directory run:

~~~powershell
cargo test --locked
cargo build --release --locked
.\target\release\akai.exe
~~~

For a GNU cross-build use the x86_64-pc-windows-gnu Rust target and corresponding MinGW-w64 linker with cargo build --release --locked --target x86_64-pc-windows-gnu. The headless UI test exercises egui interactions. Windows launch and graphics driver compatibility still need a Windows smoke test.
