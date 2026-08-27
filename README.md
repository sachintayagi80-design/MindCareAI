# MindCareAI — Explainable, auditable, safety-first wellness AI

## Problem Statement & Solution
Most AI wellness applications function as black-box LLM wrappers, lacking critical safety rails, transparency, or clinical oversight. Users receive generic advice without understanding how their data correlates to their mental state. 

**MindCareAI** is an explainable, safety-first platform that bridges this gap. It replaces black-box guessing with a real **Pattern Engine** (calculating Pearson correlations with a 1-day lag) and a live **Guardian Console**. All AI interactions are actively monitored for safety events, ensuring users receive actionable, mathematically grounded insights while administrators have auditable logs for crisis intervention.

## Quick start (local)

### Backend
```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env    # then fill in GEMINI_API_KEY (free key: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey))
# Make sure MongoDB is running locally (mongodb://localhost:27017)
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### Frontend
```bash
cd frontend
npm install
# .env already included with: REACT_APP_BACKEND_URL=http://localhost:8001
npm start
```

> **Technical Pivot Note:** Mid-build, this project successfully migrated off the dependent `emergent.sh` boilerplate platform. It now features a robust, direct integration with Google's official `@google/genai` SDK using the cutting-edge `gemini-3.6-flash` model. All AI calls (safety classifier, companion chat, streaming chat, journal prompts) degrade gracefully to hardcoded fallbacks if the key is missing or the call fails.

## Seeded demo credentials
- Demo user: `demo@mindcare.ai` / `Demo@123` (14 days of check-ins + 2 SafetyEvents)
- Guardian admin: `admin@mindcare.ai` / `Admin@123` (env-allowlisted for `/guardian`)

## Features & Originality
- **Safety-First Architecture:** Companion chat includes a live Guardian side-panel and Crisis overlay (local/international helplines, session locking, and event resolution tracking). 
- **Pattern Engine:** Mathematical rigor over LLM hallucination. Uses Pearson correlations with a 1-day lag to render interactive Recharts scatterplots showing mood/energy relationships.
- **Auditable Guardian Console:** Env-gated admin table for reviewing SafetyEvents with verdict/resolution filters.
- **Journal & Reflection:** Tags, regex search, and dynamic AI daily prompts via Gemini 3.6 Flash.
- **Panic Button:** Floating global intervention trigger on every screen.
- **Core Functionality:** JWT auth, 2-step onboarding, command palette (Cmd+K), and JSON data export.

## Endpoints (all under /api)
See `backend/server.py` — key routes: `/auth/*`, `/checkins`, `/dashboard/summary`,
`/chat`, `/chat/stream`, `/journal`, `/journal/prompt`, `/insights/patterns`,
`/insights/weekly`, `/insights/weekly/send`, `/safety/*`, `/guardian/events`, `/export`.

## Stack
FastAPI · MongoDB (motor) · Gemini 3.6 Flash (via @google/genai) · Resend · React 19 · Tailwind · shadcn/ui · Framer Motion · Recharts

## Team Details
- **Sachin Tayagi** (Solo Submitter) — Full-Stack Developer & B.Tech CSE (Data Science) Student at Buddha Institute of Technology