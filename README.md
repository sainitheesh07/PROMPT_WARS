# CareerOS — From Career Confusion to Career Clarity

An AI-powered **Career Operating System** for B.Tech / engineering college students. Unlike static job portals or generic chatbots, CareerOS is a **closed-loop execution engine**: every diagnostic quiz passed, roadmap milestone checked off, and project evaluated automatically updates your **Career Pulse**, **Verified Skill Graph**, **Living Resume**, and **Opportunity Match Scores**.

- **Live Frontend (Vercel):** https://prompt-wars-two-blush.vercel.app
- **Live Backend API (Render):** https://prompt-wars-2sza.onrender.com/health

---

## PromptWars Submission Overview

### Chosen Vertical
**EdTech & Career Intelligence — Smart, Dynamic Career Assistant for Engineering Students.**  
Designed around college students (e.g., B.Tech CSE semesters 1–8) navigating the gap between academic coursework, verifiable engineering projects, and internship/placement readiness.

### Approach and Logic
1. **Context-First Profiling:** Combines academic metadata (semester, CGPA, weekly study hours), self-assessed skills, and work-style preferences (`building_systems`, math/coding/design comfort) to rank target engineering roles transparently.
2. **Deterministic Career Pulse Scoring:** Rather than relying on opaque LLM guesses, readiness (`0–100`) is computed deterministically from five weighted dimensions (`25%` Technical Skill Coverage, `25%` Project Portfolio Strength, `20%` Learning Consistency, `15%` Professional Identity, `15%` Job Eligibility) and surfaced with a **Next Best Move** bottleneck recommendation.
3. **Hybrid AI + Contextual Fallback Architecture:** The AI Career Agent, rubric evaluator, and 2-turn mock interviewer inject live student context (skills, projects, milestones, Pulse gaps) into Gemini/OpenAI prompts when API keys are configured, and seamlessly fall back to a deterministic contextual intelligence engine if external APIs are unavailable.
4. **Closed-Loop State Synchronization:** Completing a roadmap milestone, passing a skill verification quiz, or verifying a GitHub-backed project immediately recalculates the student's skill graph, Career Pulse, Living Portfolio, and opportunity eligibility.

### How the Solution Works
1. **Frontend (`frontend/`):** React 18 + TypeScript + Vite SPA with route-level lazy code splitting (`React.lazy` + `Suspense`), keyboard-accessible Quick Jump command palette (`Ctrl+K`), ARIA landmarks/progress bars, and Recharts telemetry visualizations.
2. **Backend (`backend/`):** FastAPI REST API with PBKDF2-HMAC-SHA256 password hashing, HS256 JWT authentication, strict Pydantic input/URL validation, HTTP security headers, and GitHub repository verification (`inspect_github_repository`).
3. **Persistence (`backend/schema.sql`):** Relational schema using SQLite with WAL mode for zero-config deployments and PostgreSQL/Supabase compatibility via `DATABASE_URL`.

### Assumptions Made
- **Academic Scale:** Student CGPA is modeled on a `0.0–10.0` scale across `8` semesters (standard B.Tech curriculum), with study capacity bounded to `2–60` hours/week.
- **Unauthenticated GitHub Inspection:** Live GitHub verification inspects public repositories via GitHub's REST API; private, non-existent, or rate-limited repositories gracefully fall back to project-description and milestone rubric evaluation.
- **Ephemeral Free-Tier Storage:** On Render's free tier with local SQLite (`careeros.db`), instance restarts re-seed the demo persona (*Aarav Sharma, Sem 6 CSE*); persistent multi-user production storage assumes configuring `DATABASE_URL` with PostgreSQL/Supabase.
- **AI Availability:** Live LLM responses (`GEMINI_API_KEY` or `OPENAI_API_KEY`) are optional; when absent or unreachable, the platform remains 100% functional using the deterministic fallback engine.

### Security, Efficiency & Accessibility Highlights
- **Security:** PBKDF2-HMAC-SHA256 (`120,000` iterations), strict `HS256` JWT header verification, strict `http(s)://` URL validation (blocking `javascript:`/`data:` XSS payloads), Gemini API key passed via `x-goog-api-key` header, scoped CORS, `X-Content-Type-Options`/`X-Frame-Options`/`Referrer-Policy` headers, and per-user DB authorization checks.
- **Efficiency:** Route-based code splitting and vendor chunking (`react-vendor`, `charts`, `icons`), pooled `requests.Session()` for GitHub verification, and SQLite WAL mode.
- **Accessibility:** Skip-to-content links, semantic `<main>`/`<nav>`/`<aside>` landmarks, `role="dialog"` + arrow-key navigation in the Command Palette, explicit `<label htmlFor>` bindings, `role="alert"` error banners, and `:focus-visible` outlines.

---

## Architecture & Closed-Loop Data Flow

```
Discover (Diagnostic & Role Match)
   │  sets target_role_id + adapts milestones
   ▼
Roadmap (Week-by-Week Execution) ──► Learn & Upskill (Official Docs + Verification Quizzes)
   │                                          │
   └──────────► Build & Showcase ◄────────────┘
                (Project Milestones + AI Rubric Evaluation -> Verified Skill Badges)
                        │
                        ▼
        Career Pulse (Transparent 5-Dimension Score) + Next Best Move
          │                                       │
          ▼                                       ▼
Professional Identity (Living Resume + JD Match)  Opportunities & Job Readiness (Project-Grounded Mock Interviews)
                        ▲
                        │
             AI Career Agent (Context-Aware Co-Pilot + 1-Click Roadmap Actions)
```

### Core Relational Entities (`backend/schema.sql`)
- `users` & `student_profiles`: Academic context (college, degree, semester, CGPA), learning cadence, target role, links.
- `user_skills`: Proficiency (0–100), verification flag (`verified`), and provenance (`onboarding`, `quiz`, `project`, `roadmap`).
- `career_assessments`: Stored diagnostic inputs and compatibility rankings.
- `roadmap_milestones`: Phase-grouped weekly milestones with prerequisites and skill uplift targets.
- `learning_progress` & `quiz_attempts`: Real external resource tracking + verified diagnostic quiz history.
- `projects`: Engineering builds, milestone checklists, GitHub links, rubric scores, and verified badges.
- `opportunity_bookmarks`: Saved/applied status and custom tailored pitches.
- `agent_messages` & `activity_logs`: Persistent AI Career Agent thread and Career Pulse timeline snapshots.

### Career Pulse Formula (Transparent & Deterministic)
1. **Technical Skill Coverage (25%)** — Weighted proficiency match against target role requirements.
2. **Project Portfolio Strength (25%)** — Active/completed builds, milestone completion, GitHub repos, and AI rubric scores.
3. **Learning Consistency (20%)** — Roadmap completion, passed skill verification quizzes, resources logged, and streak.
4. **Professional Identity Strength (15%)** — Headline, bio, GitHub/LinkedIn links, and earned proof-of-work badges.
5. **Job Eligibility Progress (15%)** — Top benchmark role match score and tracked opportunity pipeline.

---

## Tech Stack
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide Icons
- **Backend:** Python FastAPI, Pydantic, PBKDF2-HMAC-SHA256 + HMAC-SHA256 JWT auth
- **Database:** Zero-config local SQLite (`careeros.db`) with PostgreSQL / Supabase schema (`backend/schema.sql`)
- **AI Provider Abstraction:** `backend/app/services/ai_provider.py` supporting `gemini` (`GEMINI_API_KEY`), `openai` (`OPENAI_API_KEY`), or automatic **Local Contextual Intelligence Engine** fallback (explicitly surfaced in the UI).

---

## Local Setup & Run Instructions

### 1. Backend (FastAPI)
```bash
cd backend
cp .env.example .env
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
API docs available at `http://127.0.0.1:8000/docs`.

### 2. Frontend (React + Vite)
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api` requests automatically to `http://127.0.0.1:8000`.

### 3. Run Automated Tests
```bash
pytest backend/tests/test_api.py -v
npm --prefix frontend run build
```

---

## 3-Minute Hackathon Demo Flow
1. Click **"Try Live Demo (Aarav, Sem 6 CSE)"** on the Landing Page (or create a fresh student via `/auth?mode=register` -> `/onboarding`).
2. Inspect **Career Dashboard** (`/dashboard`): see Aarav's live **Career Pulse**, transparent 5-dimension formula, and **Next Best Move**.
3. Open **Discover** (`/discover`): adjust interests/work-style sliders, compare roles side-by-side.
4. Open **Build & Showcase** (`/projects`): check off remaining milestones on *Distributed Token-Bucket Rate Limiter* and click **Evaluate & Issue Badges** — watch Career Pulse jump automatically.
5. Open **Job Readiness** (`/jobs`): generate a tailored internship pitch and answer a **Project-Grounded Technical Mock Interview** question tied directly to Aarav's own project.
6. Open **AI Career Agent** (`/agent`): ask *"Which skill is stopping me from getting an internship?"* and click the 1-click action chip to add a sprint directly to `/roadmap`.
7. Open **Professional Identity** (`/profile`) or `/portfolio/aarav-sharma` to inspect the auto-compiled Living Resume and print/export.

---

## Free-Tier Deployment Guide
- **Frontend (Vercel / Netlify):** Root directory `frontend`, build command `npm run build`, output directory `dist`, set `VITE_API_URL` to your deployed FastAPI URL.
- **Backend (Render / Railway / Koyeb):** Root directory `backend`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, set `SECRET_KEY`, `CORS_ORIGINS`, and optional `GEMINI_API_KEY`.
- **Database (Supabase PostgreSQL):** Execute `backend/schema.sql` in Supabase SQL Editor and set `DATABASE_URL` when scaling beyond local SQLite.
