import base64
import json
import os
import sys
import uuid

import pytest
from fastapi import HTTPException
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import ValidationError
from starlette.requests import Request

BACKEND_DIR = os.path.dirname(os.path.dirname(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

TEST_DB = os.path.join(BACKEND_DIR, "test_careeros.db")
os.environ["SQLITE_PATH"] = TEST_DB

from app.database import get_db, init_db
from app.main import _is_rate_limited, add_security_headers, app, health_check, on_startup, serve_spa
from app.models.schemas import (
    AgentChatInput,
    CareerSimulationInput,
    DiscoveryAssessmentInput,
    GitHubVerifyInput,
    InterviewEvaluateInput,
    InterviewFollowupInput,
    InterviewSessionFinalizeInput,
    OnboardingPayload,
    OpportunityBookmarkInput,
    ProfileUpdate,
    ProjectCreate,
    ProjectUpdate,
    QuizSubmission,
    ResumeMatchInput,
    RoadmapMilestoneUpdate,
    SelectTargetRoleInput,
    UserLogin,
    UserRegister,
)
from app.routers import agent, auth, discovery, learning, opportunities, profile, projects, roadmap
from app.services.ai_provider import AIProviderService
from app.services.auth_service import create_access_token, decode_access_token, get_current_user
from app.services.github_verifier import parse_github_url


@pytest.fixture(scope="module", autouse=True)
def setup_test_db():
    if os.path.exists(TEST_DB):
        os.remove(TEST_DB)
    init_db()
    on_startup()
    yield
    if os.path.exists(TEST_DB):
        os.remove(TEST_DB)


def _auth_user(token: str):
    creds = HTTPAuthorizationCredentials(scheme="Bearer", credentials=token)
    return get_current_user(creds)


def test_health_and_demo_flow():
    h = health_check()
    assert h["status"] == "ok"

    demo = auth.demo_login()
    user = _auth_user(demo["access_token"])
    assert user["email"] == "aarav.demo@careeros.dev"

    pulse = agent.get_dashboard_pulse(current_user=user)
    assert 0 < pulse["career_pulse"]["overall_score"] <= 100
    assert len(pulse["career_pulse"]["dimensions"]) == 5
    assert pulse["career_pulse"]["next_best_move"]["action_title"]


def test_end_to_end_new_student_closed_loop():
    email = "student_%s@careeros.test" % uuid.uuid4().hex[:6]
    reg = auth.register(
        UserRegister(email=email, password="password123", full_name="Priya Nair")
    )
    user = _auth_user(reg["access_token"])
    username = user["username"]

    # 1. Onboarding
    onb = profile.complete_onboarding(
        OnboardingPayload(
            college="IIIT Hyderabad",
            degree="B.Tech CSE",
            semester=5,
            graduation_year=2027,
            cgpa=8.6,
            interests=["ai", "backend", "math", "python"],
            skills=[
                {"skill_name": "Python", "category": "Language", "proficiency": 75},
                {"skill_name": "SQL & PostgreSQL", "category": "Data", "proficiency": 60},
            ],
            target_timeline_weeks=12,
            hours_per_week=14,
            github_url="https://github.com/priya-nair",
        ),
        current_user=user,
    )
    initial_pulse = onb["career_pulse"]["overall_score"]
    assert initial_pulse > 0

    # 2. Discovery Assessment + Select Role
    assess = discovery.run_assessment(
        DiscoveryAssessmentInput(
            interests=["ai", "ml", "math", "backend"],
            preferred_work_style="building_systems",
            math_comfort=5,
            coding_comfort=4,
            design_comfort=2,
            problem_domain="ai_systems",
        ),
        current_user=user,
    )
    assert len(assess["recommendations"]) >= 4

    sel = discovery.select_target_role(
        SelectTargetRoleInput(role_id="ai-ml-infra", regenerate_roadmap=True),
        current_user=user,
    )
    milestones = sel["milestones"]
    assert len(milestones) >= 4

    # 3. Complete first milestone
    ms_id = milestones[0]["id"]
    upd = roadmap.update_milestone(
        ms_id,
        RoadmapMilestoneUpdate(status="completed"),
        current_user=user,
    )
    assert upd["career_pulse"]["overall_score"] >= initial_pulse

    # 4. Pass diagnostic quiz
    quiz_res = learning.submit_quiz(
        QuizSubmission(topic="SQL & PostgreSQL", answers=[1, 1, 0, 2]),
        current_user=user,
    )
    assert quiz_res["passed"] is True
    assert quiz_res["score"] == 4
    assert quiz_res["verified_skill_unlocked"] is True

    # 5. Create & Evaluate Project
    proj = projects.create_project(
        ProjectCreate(
            title="Hybrid Semantic Code RAG Engine",
            tagline="BM25 + vector retrieval with eval suite",
            description="Built a FastAPI RAG service combining BM25 lexical search and dense embeddings with a 30-query recall@5 evaluation harness.",
            difficulty="Intermediate",
            tech_stack=["Python", "FastAPI", "LLM & RAG Engineering", "SQL & PostgreSQL"],
            github_url="https://github.com/priya-nair/code-rag",
            milestones=[
                {"id": "m1", "title": "Chunking pipeline", "done": True},
                {"id": "m2", "title": "Hybrid retriever", "done": True},
                {"id": "m3", "title": "Eval harness", "done": True},
            ],
            status="completed",
        ),
        current_user=user,
    )
    proj_id = proj["project"]["id"]

    ev = projects.evaluate_project(proj_id, current_user=user)
    assert ev["evaluation"]["score"] >= 70
    assert len(ev["evaluation"]["verified_badges"]) >= 1

    # 6. Opportunities, Bookmark, Pitch, JD match & Interview Prep
    opps = opportunities.list_opportunities(only_jobs=True, current_user=user)
    assert len(opps["opportunities"]) >= 2
    first_job_id = opps["opportunities"][0]["id"]

    bm = opportunities.bookmark_opportunity(
        OpportunityBookmarkInput(opportunity_id=first_job_id, status="applied"),
        current_user=user,
    )
    assert bm["status"] == "applied"

    pitch = opportunities.create_opportunity_pitch(first_job_id, current_user=user)
    assert "Priya Nair" in pitch["pitch"]

    prep = opportunities.get_interview_prep(current_user=user)
    assert len(prep["project_questions"]) >= 1

    iv_eval = opportunities.evaluate_interview_answer(
        InterviewEvaluateInput(
            question=prep["project_questions"][0]["question"],
            answer="We avoided cache stampede using Redis atomic locks, measured p95 latency at 35ms, and wrote pytest integration coverage.",
            context_type="Project Deep-Dive",
            project_id=proj_id,
        ),
        current_user=user,
    )
    assert iv_eval["score"] >= 60

    jd = profile.jd_match(
        ResumeMatchInput(job_description="Seeking Python, FastAPI, SQL, and RAG engineer."),
        current_user=user,
    )
    assert jd["match_score"] > 0

    # 7. AI Career Agent & Analytics
    chat = agent.chat_with_agent(
        AgentChatInput(message="Which skill is stopping me from getting an internship?"),
        current_user=user,
    )
    assert "Career Pulse" in chat["reply"]["content"]

    analytics = agent.get_analytics_overview(current_user=user)
    assert len(analytics["readiness_trend"]) >= 1

    # 7b. 6-Month Simulator, Unlock Graph, GitHub Verifier, and 2-Turn Interview Arena
    sim = agent.simulate_career_trajectory(
        CareerSimulationInput(hours_per_week=18, extra_projects=3, extra_quizzes=4),
        current_user=user,
    )
    assert len(sim["timeline"]) >= 10
    assert sim["six_month_simulated"] >= sim["starting_pulse"]

    graph = agent.get_unlock_graph(current_user=user)
    assert len(graph["skills"]) >= 3
    assert len(graph["opportunities"]) >= 1

    gh_check = projects.verify_github_repo(
        GitHubVerifyInput(github_url="https://github.com/priya-nair/code-rag"),
        current_user=user,
    )
    assert "verified" in gh_check

    followup = opportunities.generate_interview_followup(
        InterviewFollowupInput(
            question=prep["project_questions"][0]["question"],
            turn1_answer="We used hybrid search with FastAPI endpoints.",
        ),
        current_user=user,
    )
    assert followup["followup_question"]

    final_iv = opportunities.finalize_interview_session(
        InterviewSessionFinalizeInput(
            turn1_question=prep["project_questions"][0]["question"],
            turn1_answer="We used hybrid search with FastAPI and Redis cache.",
            turn2_question=followup["followup_question"],
            turn2_answer="Under 3s timeout we return cached fallback, enforce idempotency keys, and saw p95 latency stay under 45ms across 500 req/s.",
            project_id=proj_id,
        ),
        current_user=user,
    )
    assert final_iv["final_score"] >= 65
    assert final_iv["verdict"] in ("Strong Hire", "Leaning Hire", "Needs Depth")

    hist = opportunities.get_interview_history(current_user=user)
    assert len(hist["sessions"]) >= 1

    # 8. Public Living Portfolio
    pub = profile.get_public_portfolio(username)
    assert pub["user"]["full_name"] == "Priya Nair"
    assert len(pub["verified_badges"]) >= 1


def test_security_headers_auth_guard_and_cors_config():
    # Verify security headers middleware injects hardened headers
    scope = {"type": "http", "method": "GET", "path": "/health", "headers": []}
    req = Request(scope)

    async def dummy_call_next(_request):
        return JSONResponse({"status": "ok"})

    coro = add_security_headers(req, dummy_call_next)
    try:
        coro.send(None)
        raise AssertionError("Expected security middleware coroutine to return synchronously")
    except StopIteration as stop:
        res = stop.value

    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    # Verify missing or invalid credentials are rejected with 401
    with pytest.raises(HTTPException) as exc_missing:
        get_current_user(None)
    assert exc_missing.value.status_code == 401

    with pytest.raises(HTTPException) as exc_bad:
        get_current_user(HTTPAuthorizationCredentials(scheme="Bearer", credentials="invalid.jwt.token"))
    assert exc_bad.value.status_code == 401

    # Verify CORS middleware does not combine wildcard '*' with allow_credentials=True
    cors_mw = [m for m in app.user_middleware if "CORSMiddleware" in str(m.cls)]
    assert len(cors_mw) == 1
    assert "*" not in cors_mw[0].options.get("allow_origins", [])

    gzip_mw = [m for m in app.user_middleware if "GZipMiddleware" in str(m.cls)]
    assert len(gzip_mw) == 1


def test_auth_validation_and_jwt_hardening():
    with pytest.raises(ValidationError):
        UserRegister(email="not-an-email", password="password123", full_name="Invalid Email")

    email = "sec_%s@careeros.test" % uuid.uuid4().hex[:6]
    auth.register(UserRegister(email=email, password="password123", full_name="Security Tester"))

    with pytest.raises(HTTPException) as dup_exc:
        auth.register(UserRegister(email=email, password="password123", full_name="Security Tester"))
    assert dup_exc.value.status_code == 409

    with pytest.raises(HTTPException) as bad_pw:
        auth.login(UserLogin(email=email, password="wrong-password"))
    assert bad_pw.value.status_code == 401

    token = create_access_token("user-123", email)
    assert decode_access_token(token)["sub"] == "user-123"
    assert decode_access_token(token + "tamper") is None

    # Reject forged alg=none JWT
    none_header = base64.urlsafe_b64encode(json.dumps({"alg": "none", "typ": "JWT"}).encode()).rstrip(b"=").decode()
    parts = token.split(".")
    forged = "%s.%s.%s" % (none_header, parts[1], parts[2])
    assert decode_access_token(forged) is None


def test_url_validation_and_github_parser():
    with pytest.raises(ValidationError):
        OnboardingPayload(college="NIT", github_url="javascript:alert(1)")

    with pytest.raises(ValidationError):
        ProfileUpdate(linkedin_url="javascript:alert(1)")

    with pytest.raises(ValidationError):
        ProjectCreate(title="Bad URL", description="Test", live_url="data:text/html,<script>alert(1)</script>")

    assert parse_github_url("https://github.com/sainitheesh07/PROMPT_WARS.git") == ("sainitheesh07", "PROMPT_WARS")
    assert parse_github_url("https://evil.com/github.com/owner/repo") is None
    assert parse_github_url("not-a-url") is None


def test_cross_user_isolation():
    user_a_reg = auth.register(
        UserRegister(email="a_%s@careeros.test" % uuid.uuid4().hex[:6], password="password123", full_name="User Alpha")
    )
    user_b_reg = auth.register(
        UserRegister(email="b_%s@careeros.test" % uuid.uuid4().hex[:6], password="password123", full_name="User Beta")
    )
    user_a = _auth_user(user_a_reg["access_token"])
    user_b = _auth_user(user_b_reg["access_token"])

    created = projects.create_project(
        ProjectCreate(title="Alpha Private Build", description="A private student project."),
        current_user=user_a,
    )
    proj_id = created["project"]["id"]

    with pytest.raises(HTTPException) as exc_update:
        projects.update_project(proj_id, ProjectUpdate(title="Hacked"), current_user=user_b)
    assert exc_update.value.status_code == 404

    with pytest.raises(HTTPException) as exc_eval:
        projects.evaluate_project(proj_id, current_user=user_b)
    assert exc_eval.value.status_code == 404


def test_schema_indexes_partial_updates_and_ai_fallback():
    with get_db() as db:
        indexes = {
            row["name"]
            for row in db.execute("SELECT name FROM sqlite_master WHERE type = 'index'").fetchall()
        }
    assert "idx_user_skills_user_prof" in indexes
    assert "idx_projects_user_updated" in indexes
    assert "idx_roadmap_user_week" in indexes

    with pytest.raises(ValidationError):
        ProjectCreate(title="Invalid Diff", description="Desc", difficulty="Impossible")

    with pytest.raises(ValidationError):
        AgentChatInput(message="x" * 2500)

    # Partial profile & project updates should preserve untouched fields
    reg = auth.register(
        UserRegister(email="upd_%s@careeros.test" % uuid.uuid4().hex[:6], password="password123", full_name="Updater")
    )
    user = _auth_user(reg["access_token"])
    profile.update_profile(ProfileUpdate(college="NIT Trichy", headline="Systems Builder"), current_user=user)
    prof_res = profile.update_profile(ProfileUpdate(bio="Focused on distributed caching."), current_user=user)
    assert prof_res["profile"]["college"] == "NIT Trichy"
    assert prof_res["profile"]["headline"] == "Systems Builder"
    assert prof_res["profile"]["bio"] == "Focused on distributed caching."

    created = projects.create_project(
        ProjectCreate(title="Cache Engine", description="LRU cache in Python.", difficulty="Intermediate"),
        current_user=user,
    )
    pid = created["project"]["id"]
    upd_proj = projects.update_project(pid, ProjectUpdate(status="completed"), current_user=user)
    assert upd_proj["project"]["title"] == "Cache Engine"
    assert upd_proj["project"]["status"] == "completed"

    fb = AIProviderService._fallback_response("test offline")
    assert fb["ok"] is False
    assert fb["status"]["mode"] == "deterministic_fallback"


def test_spa_path_traversal_and_rate_limiter():
    # Path traversal attempts must never return files outside FRONTEND_DIST
    resp = serve_spa("../../backend/requirements.txt")
    assert not hasattr(resp, "path") or "requirements.txt" not in str(resp.path)

    resp_api = None
    with pytest.raises(HTTPException) as exc_api:
        resp_api = serve_spa("api/nonexistent")
    assert exc_api.value.status_code == 404
    assert resp_api is None

    # Rate limiter allows up to limit and blocks excess requests
    test_ip = "192.0.2.%d" % (uuid.uuid4().int % 200 + 1)
    assert _is_rate_limited(test_ip, "/api/auth/login", max_requests=2, window_seconds=60) is False
    assert _is_rate_limited(test_ip, "/api/auth/login", max_requests=2, window_seconds=60) is False
    assert _is_rate_limited(test_ip, "/api/auth/login", max_requests=2, window_seconds=60) is True
