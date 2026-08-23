# Architecture Decisions

Short record of the non-obvious technical choices in Aletheia and why they were made.

## Supabase over a custom backend

Chose Supabase (Postgres + Auth + Row Level Security) instead of building a separate custom API server. For a solo project with a hard budget constraint, Supabase's free tier gives production-grade Postgres, auth, and database-level authorization without hosting/managing a backend separately. The tradeoff: less control over backend architecture than a hand-rolled API, acceptable here since the app's logic (AI orchestration, business rules) still lives in Next.js API routes, not directly in client-side Supabase calls.

## Two visualization renderers, not one per topic

Topics are stored as `jsonb` configs matched against two reusable components (StepPlayer for linear state changes, NodeGraph for tree/graph structures) rather than a custom component per algorithm. Almost every core CS visualization reduces to one of these two patterns. Adding topic #100 means inserting a database row, not writing new rendering code. The tradeoff: some topics may not fit either pattern cleanly, a third renderer type (e.g., a pipeline/flow renderer) would need to be added for those, which the schema already anticipates (`renderer_type` is an extensible field).

## Row Level Security everywhere, not app-layer checks

Every table enforces access control at the database level via RLS policies, not just in API route logic. This means even a bug in application code can't accidentally expose another user's data, the database itself refuses the query. Verified with integration tests (`lib/rls.test.ts`) that prove cross-user access actually fails, not just that policies exist on paper.

## Gemini over OpenAI/Anthropic APIs

Chosen specifically for its genuinely free, indefinite API tier with no credit card required — a hard requirement given this is a student project with zero budget. Tradeoff: free-tier capacity is less reliable than a paid API (real 503 "overloaded" errors were hit during development), addressed with automatic retry-with-backoff and fallback to a second model (`lib/gemini.ts`), and a rate limit is enforced on our end to stay within daily quotas.

## Structured JSON output for AI responses

Both AI features (`/api/quiz`, `/api/career-plan`) use Gemini's `responseSchema` / JSON mode rather than parsing free-text responses. This guarantees a consistent shape to work with in the UI and avoids fragile string-parsing of LLM output.

## What I'd do differently at larger scale

- A dedicated backend service (not just Next.js API routes) if AI orchestration logic grew significantly more complex
- A real observability/APM tool instead of the lightweight structured logger currently in place
- Caching identical AI requests (e.g., same quiz-answer combination) to reduce redundant API calls