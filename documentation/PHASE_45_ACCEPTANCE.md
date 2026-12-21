# AKAI · Phase 45 acceptance audit

21 December 2026 · [Preview](https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/) · [Tested deployment](https://github.com/GowduDurgaMahesh/AKAI---Adaptive-Knowledge/commit/c7c711474cc01af48b471dff28b392d3ce00fcb5) · [Original acceptance criteria](PHASE_32_CORE.md)

**Decision — keep the invite-only preview. Full autonomous development remains unproven.** This concludes the scheduled assessment. Several acceptance criteria are open. The same development team ran these checks. No independent external audit was performed.

## Repeat the local path

Sign in with an invited account in an empty tab. Under Project workflow, expand **Try all six workspaces without AI** and select **Load BookNest demo**. The six documents and design are supplied fixtures. The load action refuses to overwrite existing project drafts.

1. Start the local workflow. Read and mark the PRD, TRD, App Flow, UI/UX Brief, Backend Schema and Implementation Plan in order.
2. Open Design and follow View book and Check out. Review all screens before approving this fictional revision.
3. Inspect Delivery and choose Test current files. Open Security and Code, then return to Delivery. Leave the release checkbox empty and clear the test tab.

| Workspace | Live result | Where the evidence stops |
| --- | --- | --- |
| W1 Coordinator | Passed. The workflow paused for review and reached 6/6. A separate HTTP brief produced dependent work items. | No model-generated plan, market comparison or feasibility study. |
| W2 Design | Passed. Approval stayed disabled on the second screen and required confirmation after the third. | A prepared design, without independent visual or accessibility evaluation. |
| W3 Coding | Passed. The local template produced index.html, style.css, app.js and rules.js after approval. | No arbitrary repository build or Python runtime. Standalone JavaScript tests support a restricted subset. |
| W4 Testing | Passed. 22/22 static checks and 38 isolated interactions and checks, including independent loans and isolated returns. The runner reported temporary data cleared. | Synthetic inputs and supported templates only. No real multi-user test. |
| W5 Security and privacy | Passed for detection. Four files checked, zero blockers and one device storage warning. | The sample keeps loan IDs on the device by design. A human must review that choice. Static scanning cannot certify security. |
| W6 Delivery | Passed for gating. Review became available after the flow passed. The ZIP stayed disabled without acknowledgment. | No live download, hosting or generated-site deployment. |

## The original learning goal

| Control | Evidence and verdict |
| --- | --- |
| K1 · Free access | Passed for live metadata. Default Nemotron showed ₹0 input, output and request, with zero reported key usage. Availability can change. Mock tests cover stale or paid prices, concurrent reservations, timeouts and missing costs. No live inference or forced quota exhaustion. |
| K2–3 · Plan and identify gaps | Passed for the tested HTTP requirement. The coding task identified one guide and retained prerequisite warnings. General skill diagnosis and complete language acquisition remain unimplemented. |
| K4 · Retrieve and apply | Passed for retrieval. The fixed Fetch errors guide returned one passage. Built-in HTTP examples went from 4/8 to 8/8. The preset checks do not establish that a novel rule was learned from the passage. |
| K5 · Train and measure | Passed for temporary routing only. One training round moved the sample score from 2/3 to 3/3. With one guide this measures recognition and rejection. No evidence of choosing among multiple sources on unseen tasks, training an LLM, or improving general coding ability. |
| K6 · Forget and resume | Passed for visible cleanup and local fixture recovery. Cleared plan evidence and the test tab. Local tests reopened one handover, required renewed review, edited rules.js and checked the updated backup. Fresh-device recovery, provider retention and complete erasure from physical memory remain untested. |

The guide run and the six-workspace demo were separate. The guide did not generate BookNest. No AI prompt, private save, backend modification or paid fallback was used.

## Failure cases and remaining controls

- **Passed in local tests.** A populated brief no longer masks memory-only or offline restrictions in documents. A conflicting storage implementation and a network call trigger blocking findings. Matching uses specific phrases and can miss paraphrases. General document conflict resolution remains open.
- **Passed in local tests.** Page exit clears attached manual guide excerpts and outgoing review text derived from them, and resets manual consent. Reopening or editing invalidates prior approvals or release results. Tests exercise simulated access denial, client revocation and interrupted requests.
- **Passed for a second supplied design.** Trail Count uses a two-screen form and tests field restoration. BookNest uses three screens and item state. Both use templates. **Blocked under this run's no-prompt scope** — building an unfamiliar application from only a brief, reopening it in a fresh session and independently completing a requested feature change.
- **Untested live.** Six dedicated credentials, provider failover, broader OAuth, REST, MCP and local tool operations. Revision status access and design handoffs cover only part of that goal. No live disconnect during a write, fairness comparison or full offline restart was attempted.

## Next acceptance test

Use a previously unseen inventory library with two incompatible versions. Freeze baseline requirements and hold back test cases. Change only the approved guide. Require the implementation to handle the correct failure mode, reject invalid quantities, prevent duplicate reservations and pass a two-buyer race. Repeat after cleanup with the other version and check for carryover. Reopen the handover in a fresh session, change one rule and repeat the affected checks. Record the source, revision, observed result and cost for each step. Keep deployment separate.

## Reproduce the automated checks

From the repository root with dependencies installed, run the following. The preview tests use local fixtures. Passing these checks does not verify provider availability.

```sh
for test_file in preview/*test.mjs; do node "$test_file" || exit 1; done
npm test
npm run typecheck
npm run build
```

20 preview scripts passed, 89 application tests passed, and type checking and the build completed. See [interface tests](../preview/interface-test.mjs), [requirement checks](../preview/repair-test.mjs), [runtime tests](../preview/runtime-test.mjs) and [price controls](../preview/pricing-test.mjs).
