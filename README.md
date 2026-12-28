# AKAI — Adaptive Knowledge AI

**Start here · [AKAI Desktop for Windows x64](desktop/README.md)** — Build from brief prepares a tracker proposal for review and checks it with fictional records. New Windows saves use account-bound protection. Offline build tests and requirement review are required before handover. BookNest supports student loans, returns and overdue days. Optional Nemotron chat requires your own OpenRouter key.

## Earlier hosted assistant

AKAI is an invitation-only software development assistant in development. One coordinator guides a project through research, design, coding, testing, security review and release. The goal is to keep one verified project handover document after temporary research is cleared.

**Status** · Source preview. There is no hosted studio URL yet. The public repository contains code and sample fixtures. Studio access requires a separate invitation once hosting is configured.

## Run a local preview

Use Node.js 22.12 or newer with npm. From the repository root, run the following commands.

~~~sh
npm ci --no-audit --no-fund
npm run dev
~~~

Open the local URL Vite prints and select **Open the local preview**. No account, API key or GPU is needed for the sample screens. Sign-in, inference and hosted workflows require separate configuration. Use fictional data for development.

## How a project moves through AKAI

1. Correct the brief and review assumptions with the coordinator.
2. Validate the requirements, technical choices, app flow, design brief, backend schema and implementation plan.
3. Review the design and generate supported source files. Use a manual ZIP or an authorised repository branch.
4. Run checks against the exact revision. Resolve missing evidence before requesting publication.
5. Approve important actions explicitly. Keep the verified handover for future work.

Supported examples include a static portfolio and a single-browser records app. The [shared stock preview](examples/shared-stock/README.md) is an optional studio integration for testing staff access and concurrent edits. It is disabled by default. The generator does not yet deliver a hosted multi-user app.

## Development

~~~sh
npm run typecheck
npm test
npm run build
~~~

The React client lives in apps/web. The studio API and separate generated-site service live in apps/api. Shared contracts and templates live in packages. See [the implementation plan](documentation/06_IMPLEMENTATION_PLAN.md) for design goals and acceptance criteria. Historical phase notes describe separate local exercises. Their bundles, evidence folders and local commit IDs are outside this public snapshot.

## Cost and access

The deployment configuration starts paused. Only enable a provider after confirming its free capacity, hard spending stop and data handling. Stop when free capacity runs out. A successful health response alone does not verify hosting, authentication or billing limits.

See [.env.example](.env.example) for variable names. Keep private keys and credentials in server-side secret storage. Browser variables prefixed with VITE_ are public. Never commit live environment files, project data, signing keys or database backups. See [the recovery guide](PHASE_14.md) before configuring any external deployment.

## OpenRouter and free Nemotron

The owner can choose **AI providers → Use free Nemotron** to fill in the public route. The preset clears the key field and sends nothing. [NVIDIA logs free requests](https://openrouter.ai/nvidia/nemotron-3.5-lightning:free). Use only fictional or public text. Private coordinator briefs cannot use this route.

For an isolated connectivity check, use Node 24 with dependencies installed and supply `OPENROUTER_API_KEY` through a temporary server-side secret. Never put a key in source, a Vite variable, a command argument or chat. Run `node ops/test-nemotron.mjs --send-fictional` once. This checks the account and sends at most one fixed inventory prompt. It does not register a route, read a project or print the key or model reply. Check provider activity if the result is uncertain.

For Studio, keep `COST_MODE=zero-only`. After verifying current pricing and account restrictions, add a matching entry to the Worker's `FREE_ROUTES` array. The expired example below deliberately stays disabled until reviewed. Set a short future UTC expiry only after verification.

```json
[{"provider":"openrouter","model":"nvidia/nemotron-3.5-lightning:free","privacy":"public","free":true,"hardStop":true,"limit":1,"expires":"2000-01-01T00:00:00.000Z"}]
```

Save the credential in the owner's encrypted provider form and select the route only for a public task. All workspace keys share account capacity. AKAI requires [free account status and remaining daily requests](https://openrouter.ai/docs/api/reference/limits), sets zero price limits and disables upstream fallback. A failed account check pauses the task and can count against AKAI's local reservation. Review the account before resuming. Leave the route disabled if free access cannot be verified.
