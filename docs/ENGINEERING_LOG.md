# Engineering Log

Real issues hit during development, and how they were diagnosed and fixed. Kept as a record of debugging process, not just a list of features shipped.

---

### Tailwind v4's `@theme` block didn't resolve `next/font` CSS variables
**Symptom:** custom fonts loaded (confirmed via Network tab) but never rendered, computed `font-family` fell back to Tailwind's default stack.
**Cause:** Tailwind v4 requires `@theme inline` (not plain `@theme`) when a theme variable references another CSS variable set at runtime, which is exactly what `next/font`'s class-based variables are.
**Fix:** changed `@theme` to `@theme inline` in `globals.css`.

### Next.js 16 deprecated `middleware.ts` in favor of `proxy.ts`
**Symptom:** a startup warning, easy to miss, that silently meant session-refresh logic wasn't running at all.
**Fix:** ran Next's own codemod (`npx @next/codemod@canary middleware-to-proxy .`) rather than a manual rename, to avoid missing an internal API change alongside the file rename.

### Gemini model names change faster than expected
**Symptom:** two separate 404s in a row (`gemini-2.5-flash`, then `gemini-3-flash`) as Google rolled forward their free-tier default model between when a model name was chosen and when it was tested.
**Fix:** queried the live `/v1beta/models` endpoint with the actual API key to get ground truth instead of guessing from documentation, and switched to `gemini-flash-latest`, an alias Google maintains that always points at their current recommended model, removing the need to track this manually going forward.
**Lesson:** for fast-moving free APIs, prefer alias/latest model names over pinned versions where available.

### Gemini free tier returns real 503s under load
**Symptom:** intermittent `UNAVAILABLE` errors from the API with no code issue.
**Fix:** added retry-with-backoff, and a second layer of fallback to a different model (`gemini-flash-lite-latest`) if the primary is still overloaded after retrying, implemented once as a shared helper (`lib/gemini.ts`) so both AI features get the same resilience.

### A missing RLS policy silently broke rate limiting
**Symptom:** a rate-limit feature that appeared to do nothing, no errors, but the daily cap never triggered and no usage rows were ever created.
**Cause:** the `ai_usage` table had a `SELECT` policy but no `INSERT`/`UPDATE` policy. Postgres RLS defaults to denying anything not explicitly allowed, so every write silently failed, and the code never checked the write's result, so the failure was invisible.
**Fix:** added the missing policies, and added error logging on the write so a failure like this surfaces in logs instead of failing silently in the future.
**Lesson:** a database-level security default (deny-by-default) can silently break a feature that has nothing to do with security on its face, worth testing the actual behavior, not just assuming policies work as intended.

### Supabase test clients collided over shared browser storage in tests
**Symptom:** an RLS test meant to prove User A and User B are isolated instead failed with a permissions error, the opposite of what should happen if isolation were broken.
**Cause:** the test environment (`jsdom`) provides a fake `window`/`localStorage`. Supabase's client, detecting a `window`, assumed a real browser and persisted each signed-in session to the same shared storage key, so signing in as User B silently overwrote User A's session, and the "User A" client ended up acting as User B.
**Fix:** set `persistSession: false` on test-only Supabase clients so each keeps its session in memory, fully isolated from the others.

### `vitest run` doesn't read `.env.local` by default
**Symptom:** `supabaseUrl is required` even though the value was clearly present in `.env.local`.
**Cause:** Next.js loads `.env.local` automatically; plain Vitest does not, it needs to be told explicitly.
**Fix:** used Vite's `loadEnv()` helper in `vitest.config.ts` to load and inject the file's values before tests run.

### GitHub Actions secrets attached to the wrong step
**Symptom:** CI test step failed with `supabaseUrl is required`, identical error to the one above, but this time in CI, not locally.
**Cause:** an `env:` block was nested under `npm run build`, not `npm run test`, in the workflow YAML, each `run:` step needs its own explicit `env:`, they aren't shared implicitly.
**Fix:** moved the block to the correct step.
**Lesson:** the exact same symptom had two entirely different root causes locally vs. in CI, worth confirming which environment is actually failing before assuming the previous fix applies.