import json
import uuid
from datetime import datetime, timedelta

from app.services.auth_service import hash_password
from app.services.scoring_engine import compute_career_pulse, load_student_context


def ensure_demo_user(db) -> str:
    """Return the demo user ID, seeding the demo workspace if missing."""
    existing = db.execute("SELECT id FROM users WHERE email = ?", ("aarav.demo@careeros.dev",)).fetchone()
    if existing:
        return existing["id"]
    return seed_demo_user(db)


def seed_demo_user(db) -> str:
    """Create or reset the pre-populated demo student persona and workspace."""
    # Delete existing demo user if resetting
    existing = db.execute("SELECT id FROM users WHERE email = ?", ("aarav.demo@careeros.dev",)).fetchone()
    if existing:
        db.execute("DELETE FROM users WHERE id = ?", (existing["id"],))

    user_id = str(uuid.uuid4())
    now = datetime.utcnow()

    db.execute(
        "INSERT INTO users (id, email, username, password_hash, full_name, is_demo, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)",
        (
            user_id,
            "aarav.demo@careeros.dev",
            "aarav-sharma",
            hash_password("careeros-demo-2026"),
            "Aarav Sharma",
            (now - timedelta(days=21)).isoformat() + "Z",
        ),
    )

    interests = ["backend", "systems", "databases", "ai", "apis", "scale"]
    personality = {
        "preferred_work_style": "building_systems",
        "math_comfort": 4,
        "coding_comfort": 4,
        "design_comfort": 2,
        "collaboration_preference": "small_team",
        "career_priority": "deep_engineering",
        "problem_domain": "backend_scale",
    }

    db.execute(
        """INSERT INTO student_profiles (
            user_id, college, degree, semester, graduation_year, cgpa,
            bio, headline, target_role_id, target_timeline_weeks, hours_per_week,
            interests_json, career_personality_json, github_url, linkedin_url,
            portfolio_slug, onboarding_completed, daily_learning_goal_mins, streak_days, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 75, 6, ?)""",
        (
            user_id,
            "National Institute of Technology (B.Tech CSE)",
            "B.Tech Computer Science & Engineering",
            6,
            2027,
            8.42,
            "3rd-year CSE undergraduate transitioning from competitive DSA into resilient backend systems, SQL query tuning, and applied AI infrastructure.",
            "B.Tech CSE '27 | Backend Systems & Applied AI Builder",
            "backend-distributed",
            12,
            14,
            json.dumps(interests),
            json.dumps(personality),
            "https://github.com/aarav-sharma-dev",
            "https://linkedin.com/in/aarav-sharma-cse",
            "aarav-sharma",
            now.isoformat() + "Z",
        ),
    )

    skills_seed = [
        ("Python", "Language", 82, 1, "quiz"),
        ("Data Structures & Algorithms", "CS Core", 78, 1, "onboarding"),
        ("SQL & PostgreSQL", "Data", 68, 1, "project"),
        ("REST APIs & FastAPI", "Backend", 72, 1, "project"),
        ("Git & Testing", "Engineering", 74, 0, "onboarding"),
        ("System Design & Caching", "Backend", 42, 0, "onboarding"),
        ("Docker & Linux", "Cloud/DevOps", 48, 0, "onboarding"),
        ("LLM & RAG Engineering", "AI/ML", 50, 0, "onboarding"),
        ("TypeScript & React", "Frontend", 55, 0, "onboarding"),
    ]
    now_iso = now.isoformat() + "Z"
    db.executemany(
        "INSERT INTO user_skills (id, user_id, skill_name, category, proficiency, verified, source, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [(str(uuid.uuid4()), user_id, name, cat, prof, ver, src, now_iso) for name, cat, prof, ver, src in skills_seed],
    )

    milestones_seed = [
        (
            "Foundation", 1, "Master Core SQL & PostgreSQL Query Planning",
            "Practice composite indexes, joins, transactions, and EXPLAIN ANALYZE diagnostics.",
            "skill", ["Basic relational algebra"], ["SQL & PostgreSQL"], 8, "completed",
            (now - timedelta(days=14)).isoformat() + "Z",
        ),
        (
            "Foundation", 2, "Build Typed REST APIs with FastAPI & Pydantic",
            "Design clean dependency injection, JWT authentication, and strict schema validation.",
            "skill", ["Python"], ["REST APIs & FastAPI"], 8, "completed",
            (now - timedelta(days=9)).isoformat() + "Z",
        ),
        (
            "Core Build", 4, "Build & Verify: PostgreSQL Query Profiler & Index Advisor",
            "Ship an analyzer for EXPLAIN (FORMAT JSON) plans with benchmark speedups.",
            "project", ["SQL & PostgreSQL"], ["SQL & PostgreSQL", "Python"], 12, "completed",
            (now - timedelta(days=4)).isoformat() + "Z",
        ),
        (
            "Core Build", 6, "Master System Design & Redis Caching Patterns",
            "Study token-bucket rate limiting, cache-aside, and stampede mitigation.",
            "skill", ["REST APIs & FastAPI"], ["System Design & Caching"], 10, "in_progress",
            None,
        ),
        (
            "Production & Scale", 8, "Build & Verify: Distributed Token-Bucket Rate Limiter",
            "Implement Redis Lua atomic rate limiting with 1,000 req/s load benchmarks.",
            "project", ["System Design & Caching"], ["System Design & Caching", "Docker & Linux"], 14, "pending",
            None,
        ),
        (
            "Production & Scale", 10, "Containerize Multi-Service Stack with Docker Compose",
            "Add health probes, structured logs, and Pytest CI checks.",
            "skill", ["Docker & Linux"], ["Docker & Linux", "Git & Testing"], 8, "pending",
            None,
        ),
        (
            "Job Ready", 12, "Publish Living Portfolio & Complete Backend Interview Drills",
            "Audit LinkedIn/GitHub gaps and run project-grounded technical mock interviews.",
            "career", ["Distributed Token-Bucket Rate Limiter"], ["Technical Communication"], 6, "pending",
            None,
        ),
    ]
    db.executemany(
        """INSERT INTO roadmap_milestones (
            id, user_id, role_id, phase, week_number, title, description,
            milestone_type, prerequisites_json, skills_gained_json, estimated_hours, status, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        [
            (
                str(uuid.uuid4()), user_id, "backend-distributed", phase, wk, title, desc,
                mtype, json.dumps(prereq), json.dumps(gained), hrs, status, comp_at,
            )
            for phase, wk, title, desc, mtype, prereq, gained, hrs, status, comp_at in milestones_seed
        ],
    )

    # Seed 2 projects: 1 verified completed, 1 active in progress
    db.execute(
        """INSERT INTO projects (
            id, user_id, title, tagline, description, difficulty, tech_stack_json,
            milestones_json, github_url, live_url, status, ai_score, ai_feedback_json,
            verified_badges_json, is_featured, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)""",
        (
            str(uuid.uuid4()),
            user_id,
            "PostgreSQL Query Profiler & Index Advisor",
            "EXPLAIN ANALYZE parser that detects sequential scan bottlenecks and recommends composite indexes",
            "Built a FastAPI + PostgreSQL diagnostic CLI and API that seeds 250k synthetic order rows, parses EXPLAIN (FORMAT JSON) plans, detects high-cost sequential scans, and validates 14x query latency reductions after composite B-Tree indexing.",
            "Intermediate",
            json.dumps(["Python", "PostgreSQL", "SQL", "FastAPI", "Pytest"]),
            json.dumps([
                {"id": "m1", "title": "Seed 250k relational benchmark rows", "done": True},
                {"id": "m2", "title": "Parse EXPLAIN JSON plan nodes", "done": True},
                {"id": "m3", "title": "Recommend composite indexes & verify speedup", "done": True},
            ]),
            "https://github.com/aarav-sharma-dev/pg-index-advisor",
            "https://pg-advisor-demo.example.com",
            "completed",
            86,
            json.dumps({
                "score": 86,
                "rubric": {"completeness": 33, "relevance": 30, "technical_complexity": 23},
                "strengths": [
                    "Public GitHub repository attached with reproducible benchmark dataset.",
                    "3/3 engineering milestones completed with measurable 14x latency improvement.",
                    "Directly proves SQL & PostgreSQL and REST APIs & FastAPI competence.",
                ],
                "improvements": [
                    "Add containerized Docker Compose benchmark runner for 1-command reproduction.",
                ],
                "verified_badges": ["SQL & PostgreSQL", "REST APIs & FastAPI", "Python"],
                "summary": "Evaluated against Backend & Distributed Systems Engineer rubric: 86/100.",
            }),
            json.dumps(["SQL & PostgreSQL", "REST APIs & FastAPI", "Python"]),
            (now - timedelta(days=10)).isoformat() + "Z",
            (now - timedelta(days=4)).isoformat() + "Z",
        ),
    )

    db.execute(
        """INSERT INTO projects (
            id, user_id, title, tagline, description, difficulty, tech_stack_json,
            milestones_json, github_url, live_url, status, ai_score, ai_feedback_json,
            verified_badges_json, is_featured, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, '[]', 1, ?, ?)""",
        (
            str(uuid.uuid4()),
            user_id,
            "Distributed Token-Bucket Rate Limiter",
            "Redis Lua atomic API gateway rate limiter with burst telemetry",
            "Implementing per-tenant token-bucket rate limiting middleware in FastAPI backed by atomic Redis Lua scripts to prevent race conditions under concurrent API spikes.",
            "Intermediate",
            json.dumps(["Python", "FastAPI", "Redis", "Docker"]),
            json.dumps([
                {"id": "m1", "title": "Implement core token-bucket algorithm", "done": True},
                {"id": "m2", "title": "Wire atomic Redis Lua script middleware", "done": True},
                {"id": "m3", "title": "Run 1,000 req/s load test & record p95", "done": False},
                {"id": "m4", "title": "Package with Docker Compose & README", "done": False},
            ]),
            "https://github.com/aarav-sharma-dev/token-bucket-gateway",
            "",
            "in_progress",
            (now - timedelta(days=3)).isoformat() + "Z",
            now.isoformat() + "Z",
        ),
    )

    # Learning progress & quiz attempt
    for res_id, status, mins in [
        ("res-postgres-tutorial", "completed", 420),
        ("res-fastapi-docs", "completed", 360),
        ("res-sysdesign-primer", "in_progress", 195),
        ("res-docker-getstarted", "in_progress", 90),
    ]:
        db.execute(
            "INSERT INTO learning_progress (id, user_id, resource_id, status, minutes_logged, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), user_id, res_id, status, mins, now.isoformat() + "Z"),
        )

    db.execute(
        "INSERT INTO quiz_attempts (id, user_id, topic, skill_name, score, total_questions, passed, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)",
        (str(uuid.uuid4()), user_id, "SQL & PostgreSQL", "SQL & PostgreSQL", 4, 4, (now - timedelta(days=6)).isoformat() + "Z"),
    )

    # Bookmarks
    for opp_id, st in [
        ("job-demo-backend-intern", "saved"),
        ("opp-gsoc-2026", "saved"),
        ("opp-sih-hackathon", "applied"),
    ]:
        db.execute(
            "INSERT INTO opportunity_bookmarks (id, user_id, opportunity_id, status, custom_pitch, updated_at) VALUES (?, ?, ?, ?, '', ?)",
            (str(uuid.uuid4()), user_id, opp_id, st, now.isoformat() + "Z"),
        )

    # Activity history for Progress Analytics trend
    history_points = [
        (18, "onboarding", "Completed Career Diagnostic & Selected Backend Track", 12.0, 38.0),
        (14, "roadmap", "Completed Milestone: Master Core SQL & PostgreSQL Query Planning", 7.5, 45.5),
        (9, "learning", "Completed FastAPI Official Guide & Passed Diagnostics", 8.0, 53.5),
        (6, "quiz", "Scored 4/4 on SQL & PostgreSQL Verification Quiz", 6.5, 60.0),
        (4, "project", "Verified Project: PostgreSQL Query Profiler (86/100)", 11.2, 71.2),
    ]
    for days_ago, ev_type, title, delta, snap in history_points:
        db.execute(
            "INSERT INTO activity_logs (id, user_id, event_type, title, delta_score, pulse_snapshot, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (str(uuid.uuid4()), user_id, ev_type, title, delta, snap, (now - timedelta(days=days_ago)).isoformat() + "Z"),
        )

    # Compute current live pulse for final snapshot consistency
    ctx = load_student_context(db, user_id)
    pulse = compute_career_pulse(ctx)
    db.execute(
        "INSERT INTO agent_messages (id, user_id, role, content, metadata_json, created_at) VALUES (?, ?, 'assistant', ?, ?, ?)",
        (
            str(uuid.uuid4()),
            user_id,
            "Welcome back, Aarav. Your Career Pulse is **%.1f/100** for **Backend & Distributed Systems Engineer**. Your SQL & FastAPI foundations are verified, and your single highest-leverage move right now is finishing load benchmarks on **Distributed Token-Bucket Rate Limiter** to close your **System Design & Caching** gap (42%% -> 70%%)."
            % pulse["overall_score"],
            json.dumps({
                "suggested_actions": [
                    {"label": "Open Rate Limiter Build", "type": "navigate", "route": "/projects"},
                    {"label": "Add Redis Load-Test Milestone", "type": "add_milestone", "payload": {
                        "title": "Benchmark Rate Limiter at 1,000 req/s",
                        "description": "Measure p50/p95 latency and verify zero race conditions under concurrent load.",
                        "phase": "Core Build",
                        "week_number": 7,
                        "milestone_type": "project",
                        "skills_gained": ["System Design & Caching"],
                        "estimated_hours": 5,
                    }},
                ]
            }),
            now.isoformat() + "Z",
        ),
    )

    return user_id
