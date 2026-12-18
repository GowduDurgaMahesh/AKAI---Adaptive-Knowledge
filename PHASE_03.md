# AKAI 03 — GitHub identity and invitations

This branch includes all earlier migrations. The unconfigured build shows a setup message and an optional local sample draft at /preview. No demo identity is accepted. A configured build removes that route. Sign-in proceeds via Supabase Auth with GitHub OAuth and PKCE. A valid login alone gives no project access.

## Preview setup (no credentials in Git)

1. Run npm ci and npm run dev from the AKAI folder. Use the exact local origin printed by Vite. Configure only an isolated development project after confirming its free plan and spend controls. Do not test on existing production data.
2. For a fresh Supabase project apply 001 through 006 in filename order with the trusted migration role. On an unchanged Phase 02 development project apply only 006. Keep akai unexposed. Never upload tests/db/fixture.sql. The public.akai_access function must be callable by authenticated users via the Data API. No privileged server key is used in the browser.
3. Configure only GitHub in Supabase Auth. Disable other providers, anonymous sign-in and manual identity linking. Permit first OAuth authentication for new invited identities. Supabase may create an Auth user for an uninvited visitor. Only the verified owner or accepted invitees become AKAI accounts.
4. In GitHub OAuth settings enter the callback shown by Supabase for the GitHub provider. Store the OAuth client ID and secret in Supabase only. Allow the exact app return URL in Supabase, e.g. http://localhost:5173/auth/callback. The two callbacks serve different purposes. Configure a separate production callback and site URL when authorised. Serve all application routes through the SPA entry.
5. Put VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local and restart Vite. Never use a secret or service-role key. Set both or neither. No AI credentials are needed.
6. Sign in as the intended owner. Access required is expected on first login. In the trusted SQL editor verify the matching GitHub provider_id (numeric GitHub ID, not a handle) and auth user UUID against the owner's account. Run the statement below once, replacing both placeholders. Refresh /projects. No first-visitor or email-based promotion is allowed.

~~~sql
select akai.bootstrap_owner('<verified-auth-uuid>'::uuid, '<numeric-github-id>');
~~~

7. Create a project and go to Manage members. Choose a numeric GitHub ID, viewer/editor and expiry. Share the generated link privately once. Replacement invalidates the previous pending link. Accept with the intended identity in a separate browser. Revoke the membership and recheck the saved project URL. Sign out ends the current browser session.
8. Repeat tests with a wrong account, expired and reused links, denied access and multiple tabs. Check the database role and session mapping on the hosted instance. Verify auth.sessions access for the migration-owned routines. Never grant direct auth schema reads to application clients.

## Design decisions and limitations

- This phase uses one narrowly scoped Postgres RPC through Supabase JS. The Worker still serves health only. Future Worker commands must enforce identical checks. No project data is loaded before the session RPC confirms access. Account visibility refreshes on focus and every 30 seconds. The server checks new requests against live membership. A prior screen may remain visible until refresh.
- Project creation defaults to manual mode. Only plain project summaries and membership administration are live in the configured UI. The coordinator and code workspaces are later phases. No automated email is sent.
- Generated links carry a 64-hex secret in a URL fragment to keep it out of hosting request paths. The app removes it from view and retains it per tab during OAuth. It also handles the original /invite/:token path. Do not log invitation bodies or URLs. Only a SHA-256 digest of a high-entropy token is stored. This differs from Document 05's keyed digest. Before production, implement server-held peppering through a trusted backend or approve this change. Do not place a pepper in Vite.
- The RPC does not provide brute-force rate limits or owner step-up reauthentication. Add these, request-level cost enforcement and the operational approvals workflow before production. The current owner confirms member removal in the browser. No paid resource, remote deployment or GitHub repository is provisioned.
- Review https://supabase.com/docs/guides/auth/social-sign-in/auth-github and https://supabase.com/docs/guides/auth/sessions/pkce-flow when wiring accounts.

## Local verification

Run npm run typecheck, npm test and npm run build. Follow supabase/README.md for npm run test:db with PostgreSQL 17. The harness now applies six migrations and uses test doubles for auth.users, identities, JWT/session mapping and Storage. Both clean builds exercise protected bootstrap, two concurrent acceptance transactions, expiry, cancellation, decline, replay, wrong identity, revoked access, lost session and previous checks. The simulated failed migration remains 005.

Optional browser test on Linux with Python Playwright and Chromium installed: python tests/db/browser_smoke.py. Set CHROMIUM_PATH if using a system browser. It starts Vite on port 5183 and intercepts a fictitious Supabase origin. This tests browser transitions independently of the database. It is not a real provider login. Keep all hosted sign-in and integration checks pending until verified.
