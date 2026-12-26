# AKAI Desktop · Phase 71

One native Rust application for Windows x64. Build a small relational tracker and use it in the same window. The interface uses egui and OpenGL. No browser, server, sign-in, Node.js, AI API or subscription is required.

## Start

Extract the Windows archive and run AKAI.exe. This is an unsigned preview. Windows may warn about an unknown publisher. You can also build from the source below.

1. Explore the fictional Study planner. Click a subject inside an assignment to see its parent record. Use Edit to make changes or confirm deletion.
2. Choose New project for BookNest, Stockroom or a blank project. Rename it in the project box.
3. Select Build table. The first field is a unique text label. Add text, nonnegative whole numbers, checkboxes or links to earlier tables. Create parent records first. Links survive renames and block deletion of referenced records.
4. Use Add record and Apply. Search covers display values in the selected table.
5. Choose Save a copy to write a new timestamped JSON file under %USERPROFILE%\AKAI. Open saved copy lists those files newest first. Each launch starts with the sample. Files are plain text, so keep them private. There is no automatic backup or sync.

## Scope

This is the primary desktop entry point. Earlier web and CLI experiments remain separate. This release covers the tracker builder and editor. It does not port the hosted coordinator, AI services or earlier project formats. Tables have fixed fields after creation. Projects support up to 32 tables, 16 fields per table and 8 MB per saved file. Designed for small datasets.

## Build on Windows

Install stable Rust for x64 Windows and its required linker. From this directory run:

~~~powershell
cargo test --locked
cargo build --release --locked
.\target\release\akai.exe
~~~

For a GNU cross-build use the x86_64-pc-windows-gnu Rust target and corresponding MinGW-w64 linker with cargo build --release --locked --target x86_64-pc-windows-gnu. The headless UI test exercises egui interactions. Windows launch and graphics driver compatibility still need a Windows smoke test.
