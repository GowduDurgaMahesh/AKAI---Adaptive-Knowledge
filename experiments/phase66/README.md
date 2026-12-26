# AKAI Phase 66 — LangGraph.js and Rust

This Node experiment runs the fictional BookNest project through six workspaces. It only uses the checked-in preview modules. It has its own dependencies and no connection to the hosted preview, Supabase or a model provider.

## Reproduce

Use Node 24 from a checkout of the integration/nemotron-free branch. Run the commands from this directory. Only installation needs the npm registry.

~~~sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run demo
~~~

The demo answers yes to **fictional** review prompts. It starts with an incorrect checkout rule, pauses at repair, reconstructs the graph from an in-memory checkpoint, approves one deterministic fix and retests. Expect revision 2, 27 successful interaction steps, zero privacy findings and no remaining checkpoint. “Ready” ends the dry run. No archive is created or deployed.

## How it works

1. Coordinator presents six fixed document headings for a simulated review. The Rust core checks completion.
2. Design pauses for approval of the three-screen fixture.
3. Coding builds four temporary files with the existing template generator.
4. Testing runs static checks and the existing fixed runner in a simulated DOM. A failed checkout rule can trigger one approval-bound correction and retest.
5. Privacy stops the run on any finding, including review-only items.
6. Delivery recomputes release checks and uses the Rust permissions before and after a separate dry-run decision.

Use session("clean"), session("broken"), session("repeat") or session("privacy") from graph.mjs. Await start(), review the returned ticket and pass the same ticket and a boolean to resume(). A ticket is scoped to one interruption and revision. Call cancel() to discard a paused session. The tests cover concurrent runs, replay, refusal, repeated errors and privacy findings.

## Limits and next decision

MemorySaver holds checkpoints in Node process memory. recover() recompiles the graph against the same saver. A process restart loses all progress. Completion, rejection, cancellation and handled execution errors delete the thread. Callers own any returned summaries. The demo uses no project inputs, real sign-in, external approval service or deployment. The test runner simulates browser controls. It does not establish browser compatibility or production authorization.

Keep this dependency outside the Pages bundle. The clean local install added 22 packages and occupied about 70 MiB on the test machine. That figure measures installed files, not download size or RAM. Before considering integration, compare the workflow against the existing Rust coordinator, including memory use, explicit opt-in recovery and approval invalidation on real project edits.
