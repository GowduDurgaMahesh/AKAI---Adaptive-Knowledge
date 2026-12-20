# AKAI — Adaptive Knowledge AI

AKAI is an invitation-only software development assistant in development. One coordinator guides a project through research, design, coding, testing, security review and release. The goal is to keep one verified project handover document after temporary research is cleared.

**[Open AKAI — invite-only web preview](https://gowdudurgamahesh.github.io/AKAI---Adaptive-Knowledge/)**

Sign in with your invited GitHub account. To try fictional examples without an AI request, open **Testing → Phone and desktop sample checks**. Use only public information in AI prompts. Generated sites stay local until you publish them yourself.

The hosted preview is under evaluation. [Preview source and operating notes](https://github.com/GowduDurgaMahesh/AKAI---Adaptive-Knowledge/tree/integration/nemotron-free/preview) are maintained separately from the local Studio below.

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
