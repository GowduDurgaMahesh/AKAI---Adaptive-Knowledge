# Invite-only coordinator preview

This standalone GitHub Pages preview uses the registered GitHub OAuth callback and the AKAI Supabase project. It leaves Studio and the project database unchanged. Deploy index.html and check.js with a .nojekyll marker on gh-pages. The previous sign-in-only revision is 7129304d06141d3c73099ece8a92cc39ec59e4ac.

Deploy supabase/functions/coordinator as coordinator. The function uses application-level authentication. It forwards the caller's JWT with the publishable API key to the existing akai_access session RPC before any OpenRouter request. This checks the live Supabase session, GitHub subject and active invitation. Gateway legacy JWT verification is off for asymmetric signing compatibility. Never use service role here.

Set OPENROUTER_API_KEY only through the Supabase project Edge Function Secrets panel. GitHub Actions secrets are separate. Keep the account unfunded. The preview only sends explicitly confirmed public descriptions and a fixed instruction. The provider may log inputs. Never submit confidential information. The credential filter is only a precaution. The answer is plain text, never executed. This preview has no saved conversations or project context. It shares the provider's free quota and has no individual user quotas.

Run node preview/test.mjs and node preview/interface-test.mjs from the repo root with Node 24. Both use simulated services. A live sign-in does not send a model request. Sign out to close the session. For rollback restore the previous page and disable the function separately.

## Interactive coordinator

The Chat, Roadmap and Documents views share a public brief and temporary reference notes. Every request shows the exact user content and the number of complete prior exchanges included (at most four within 8,000 characters). Instructions for the selected mode are added server-side. Unsent messages, document edits, checklist status and earlier roadmap output are excluded. Copy important decisions into the brief. Reference notes are supplied by the user and never fetched from links.

Drafting uses one model call. All six sections must pass structural validation before replacing the existing set. Review factual accuracy manually. Download produces a single plain-text file containing the current documents and manual checklist. No automatic upload, saved chat or background job. Forget notes clears chat too. Existing generated documents may contain material derived from the notes. Clear project to remove all drafts from the tab. External provider logs are outside this control.

The previous roadmap-only Pages commit is 9c4e72f8e10e5a28f6213f0bd336da985e85cdec. The new backend still accepts its plan requests. Deploy backend first. Test with node preview/test.mjs and node preview/interface-test.mjs from the repository root.
