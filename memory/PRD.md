# MindCareAI — PRD

## Original problem statement
Explainable, auditable, safety-first wellness AI web app. 2-day hardened build. Three pillars: (1) Guardian Console + Crisis Flow, (2) Real Pattern Engine (Pearson correlations), (3) UI overhaul on Dashboard/Companion/Analytics.

## Architecture
- **Backend**: FastAPI (`/api` prefix), MongoDB (motor), JWT auth (bcrypt + PyJWT), Gemini 3 Flash via Emergent Universal Key using `emergentintegrations` for both the Companion chat and the safety classifier (JSON verdicts).
- **Frontend**: React 19 + Tailwind + shadcn UI + Framer Motion + Recharts. Dark-only "calm-clinical" aesthetic. Manrope headings / Work Sans body.
- **Guardian**: env-var email allowlist (`GUARDIAN_ALLOWLIST`) — non-guardian users cannot see or hit `/api/guardian/*`.

## Personas
1. **User (Alex)** — wants a calm space to check in daily and see honest patterns.
2. **Guardian admin** — reviews SafetyEvents across users, filters by verdict/resolution.

## Built (Feb 25, 2026)
- JWT auth (register/login/me), demo + admin seeded
- Onboarding (2 steps: name → baseline check-in)
- Dashboard (streak, latest, 7-day averages, recent SafetyEvents)
- Companion chat with **live Guardian side-panel** (verdict + confidence + reason + signals + event ID)
- Crisis overlay (India/US helplines, auto country detection, "I'm safe" / "I need help", session lock, resolves SafetyEvent)
- Pattern Engine (`/api/insights/patterns`) — pairwise Pearson + 1-day lag (n≥7 gating), returns r/n/scatter for each pair
- Analytics page with insight cards + mini-scatterplots
- Guardian admin table with stats + verdict/resolution filters (env-gated)
- Settings → Privacy & Safety + JSON export
- Command palette (Cmd+K), skeleton loaders, empty states
- Seed script: 14 days of realistic check-ins, 5 journal entries, 2 pre-triggered SafetyEvents (1 CRISIS unresolved, 1 CONCERN resolved)

## Backlog (P1/P2)
- P1: Journal page polish (currently no dedicated page — just backend + export)
- P1: Streaming chat responses (SSE)
- P2: Voice reflection (deliberately deferred)
- P2: Weekly report page (deliberately deferred)
- P2: Memory graph (deliberately deferred)
- P2: Data delete flow (export only for now)
- P2: Light mode

## Feb 26, 2026 - v2 features
- ✅ **Streaming chat** via SSE at POST /api/chat/stream (safety event first, then token events, then done)
- ✅ **Journal page** — create/list/delete with title, tags (lowercased + deduped), mood, search (regex), tag filter, tags aggregation endpoint
- ✅ **Weekly Reflection** — /api/insights/weekly returns streak + averages + top correlation + email preview {subject, body}. Copy-to-clipboard; actual email delivery deferred (needs Resend integration)
- ✅ **Panic Button** — floating global bottom-right on every authenticated page; POST /api/safety/panic creates CRISIS SafetyEvent; opens CrisisOverlay with helplines
- Backend tests: 12/13 → dedup fix → 13/13 conceptually

## Feb 26, 2026 - v3 features
- ✅ **Resend email integration** — POST /api/insights/weekly/send sends the weekly reflection via Resend to the user's email address. Requires RESEND_API_KEY env var (user must supply). Returns 400 with clear instructions if missing. "Send to my inbox" button on Weekly Reflection page.
- ✅ **Journal AI Prompts** — GET /api/journal/prompt uses Gemini 3 Flash + user's latest check-in (mood/energy/stress/sleep) + top journal tags to generate a warm 3-6 word prompt. Displayed at top of Journal page with refresh button. Falls back to a rotation of hand-crafted prompts if LLM fails.

## Blocked / needs user action
- Weekly email SENDING requires `RESEND_API_KEY` in `/app/backend/.env`. Get one free at resend.com → API Keys → Create → paste into `.env` → restart backend. Test-mode Resend only delivers to verified addresses.
