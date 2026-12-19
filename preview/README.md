# Invite-only coordinator preview

This standalone GitHub Pages preview uses the registered GitHub OAuth callback and the AKAI Supabase project. It leaves Studio and the project database unchanged. Deploy index.html and check.js with a .nojekyll marker on gh-pages. The previous sign-in-only revision is 7129304d06141d3c73099ece8a92cc39ec59e4ac.

Deploy supabase/functions/coordinator as coordinator. The function uses application-level authentication. It forwards the caller's JWT with the publishable API key to the existing akai_access session RPC before any OpenRouter request. This checks the live Supabase session, GitHub subject and active invitation. Gateway legacy JWT verification is off for asymmetric signing compatibility. Never use service role here.

Set OPENROUTER_API_KEY only through the Supabase project Edge Function Secrets panel. GitHub Actions secrets are separate. Keep the account unfunded. The preview only sends explicitly confirmed public descriptions and a fixed instruction. The provider may log inputs. Never submit confidential information. The credential filter is only a precaution. The answer is plain text, never executed. This preview has no saved conversations or project context. It shares the provider's free quota and has no individual user quotas.

Run node preview/test.mjs and node preview/interface-test.mjs from the repo root with Node 24. Both use simulated services. A live sign-in does not send a model request. Sign out to close the session. For rollback restore the previous page and disable the function separately.
