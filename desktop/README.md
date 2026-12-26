# AKAI Desktop · Phase 73

One native Rust application for Windows x64. Build a small relational tracker and use it in the same window. The interface uses egui and OpenGL. Tracker editing and the workflow coordinator run offline. Optional cloud chat requires internet access and an OpenRouter key.

## Start

Extract the Windows archive and run AKAI.exe. This is an unsigned preview. Windows may warn about an unknown publisher. You can also build from the source below.

1. Explore the fictional Study planner. Click a subject inside an assignment to see its parent record. Use Edit to make changes or confirm deletion.
2. Choose New project for BookNest, Stockroom or a blank project. Rename it in the project box.
3. Select Build table. The first field is a unique text label. Add text, nonnegative whole numbers, checkboxes or links to earlier tables. Create parent records first. Links survive renames and block deletion of referenced records.
4. Use Add record and Apply. Search covers display values in the selected table.
5. Choose Save a copy to write a new timestamped JSON file under %USERPROFILE%\AKAI. Open saved copy lists those files newest first. Each launch starts with the sample. Files are plain text, so keep them private. There is no automatic backup or sync.

## Nemotron chat · Phase 73

1. Select Nemotron chat and enter an OpenRouter key in the masked field. Never paste a key into the message box.
2. Ask a question or select Analyze requirements and draft a brief. For example, ask for a student reading tracker with a shelf, books and a reading status.
3. Send to OpenRouter authorizes a single chat request with your current text and up to three previous visible exchanges. The app checks the public model catalog before sending. OpenRouter and its provider process shared text under their own policies. Keep secrets and personal data out of chat.
4. Review the reply. Use reply as coordinator draft is available for replies up to 2,000 characters when the coordinator is empty. Review or edit the imported text before preparing the plan. The model cannot execute instructions or change tables.
5. Clear chat and key removes the active conversation and credential from the app's chat state. Opening a different project resets chat. This does not recall already submitted requests. Project files exclude the key and chat history. Draft text you explicitly import is part of the project when saved.

The client pins nvidia/nemotron-3.5-lightning:free, requires zero catalog prices, caps prompt, completion, request and image prices at zero and disables provider fallback. Missing pricing, rate limits and unavailable routes stop the request. There are no automatic chat retries. Endpoint availability can change. Model tests use simulated responses.

## Coordinator · Phase 72

Open Coordinator in the sidebar. Enter a goal and select Prepare plan. The workflow follows the current tracker schema. It does not infer fields from natural language. Build tables manually before approving the design.

- Manual mode waits for Run local checks. Automatic mode runs the same checks after approval. Both require a separate final decision.
- Schema and relationship validation precede a JSON round trip and a parallel field-name scan. A field-name match is a reminder to review the data, not a comprehensive privacy assessment. Only transient worker startup errors get up to two retries.
- Edit the project to fix a failure. Any successful change clears earlier approval. Save a copy to checkpoint a draft or plan. Reopening requires fresh approval. Phase 71 copies are supported. There is no autosave.
- Approve handover creates one document containing the goal, schema and results. Select Copy document or Save a copy before editing again. Edits clear the active handover. Earlier local files are never deleted. A saved copy contains tracker records as well as the document.

## Scope

This is the primary desktop entry point. Earlier web and CLI experiments remain separate. This release covers the tracker builder, editor, local workflow coordinator and optional Nemotron chat. Hosted accounts and cloud saves remain separate. Tables have fixed fields after creation. Projects support up to 32 tables, 16 fields per table and 8 MB per saved file. Designed for small datasets.

## Build on Windows

Install stable Rust for x64 Windows and its required linker. From this directory run:

~~~powershell
cargo test --locked
cargo build --release --locked
.\target\release\akai.exe
~~~

For a GNU cross-build use the x86_64-pc-windows-gnu Rust target and corresponding MinGW-w64 linker with cargo build --release --locked --target x86_64-pc-windows-gnu. The headless UI test exercises egui interactions. Windows launch and graphics driver compatibility still need a Windows smoke test.
