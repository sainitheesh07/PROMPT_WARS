-- CareerOS PostgreSQL / Supabase Compatible Relational Schema
-- Mirrors the local SQLite schema used for zero-config development.

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    is_demo INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS student_profiles (
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    college TEXT DEFAULT '',
    degree TEXT DEFAULT 'B.Tech Computer Science & Engineering',
    semester INTEGER DEFAULT 5,
    graduation_year INTEGER DEFAULT 2027,
    cgpa REAL DEFAULT 8.0,
    bio TEXT DEFAULT '',
    headline TEXT DEFAULT '',
    target_role_id TEXT DEFAULT 'backend-distributed',
    target_timeline_weeks INTEGER DEFAULT 12,
    hours_per_week INTEGER DEFAULT 12,
    interests_json TEXT DEFAULT '[]',
    career_personality_json TEXT DEFAULT '{}',
    github_url TEXT DEFAULT '',
    linkedin_url TEXT DEFAULT '',
    portfolio_slug TEXT DEFAULT '',
    onboarding_completed INTEGER DEFAULT 0,
    daily_learning_goal_mins INTEGER DEFAULT 60,
    streak_days INTEGER DEFAULT 1,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_skills (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skill_name TEXT NOT NULL,
    category TEXT NOT NULL,
    proficiency INTEGER NOT NULL DEFAULT 0,
    verified INTEGER NOT NULL DEFAULT 0,
    source TEXT DEFAULT 'onboarding',
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, skill_name)
);

CREATE TABLE IF NOT EXISTS career_assessments (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    answers_json TEXT NOT NULL,
    recommendations_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS roadmap_milestones (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id TEXT NOT NULL,
    phase TEXT NOT NULL,
    week_number INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    milestone_type TEXT NOT NULL,
    prerequisites_json TEXT DEFAULT '[]',
    skills_gained_json TEXT DEFAULT '[]',
    estimated_hours INTEGER DEFAULT 6,
    status TEXT DEFAULT 'pending',
    completed_at TEXT
);

CREATE TABLE IF NOT EXISTS learning_progress (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource_id TEXT NOT NULL,
    status TEXT DEFAULT 'not_started',
    minutes_logged INTEGER DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, resource_id)
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic TEXT NOT NULL,
    skill_name TEXT NOT NULL,
    score INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    passed INTEGER NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    tagline TEXT DEFAULT '',
    description TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    tech_stack_json TEXT DEFAULT '[]',
    milestones_json TEXT DEFAULT '[]',
    github_url TEXT DEFAULT '',
    live_url TEXT DEFAULT '',
    status TEXT DEFAULT 'planned',
    ai_score INTEGER,
    ai_feedback_json TEXT,
    verified_badges_json TEXT DEFAULT '[]',
    is_featured INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS opportunity_bookmarks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    opportunity_id TEXT NOT NULL,
    status TEXT DEFAULT 'saved',
    custom_pitch TEXT DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, opportunity_id)
);

CREATE TABLE IF NOT EXISTS agent_messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    metadata_json TEXT DEFAULT '{}',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    delta_score REAL DEFAULT 0,
    pulse_snapshot REAL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS interview_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    project_id TEXT,
    context_type TEXT NOT NULL,
    turn1_question TEXT NOT NULL,
    turn1_answer TEXT NOT NULL,
    turn2_question TEXT NOT NULL,
    turn2_answer TEXT NOT NULL,
    final_score INTEGER NOT NULL,
    verdict TEXT NOT NULL,
    feedback_json TEXT DEFAULT '{}',
    created_at TEXT NOT NULL
);

