import os
import sys
import uuid

import pytest
from fastapi.security import HTTPAuthorizationCredentials

BACKEND_DIR = os.path.dirname(os.path.dirname(__file__))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

TEST_DB = os.path.join(BACKEND_DIR, "test_careeros.db")
os.environ["SQLITE_PATH"] = TEST_DB

from app.database import init_db
from app.main import health_check, on_startup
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
    ProjectCreate,
    QuizSubmission,
    ResumeMatchInput,
    RoadmapMilestoneUpdate,
    SelectTargetRoleInput,
    UserRegister,
)
from app.routers import agent, auth, discovery, learning, opportunities, profile, projects, roadmap
from app.services.auth_service import get_current_user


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
