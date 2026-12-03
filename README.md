# CareerOS — From Career Confusion to Career Clarity

An AI-powered **Career Operating System** for B.Tech / engineering college students. Unlike static job portals or generic chatbots, CareerOS is a **closed-loop execution engine**: every diagnostic quiz passed, roadmap milestone checked off, and project evaluated automatically updates your **Career Pulse**, **Verified Skill Graph**, **Living Resume**, and **Opportunity Match Scores**.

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
