import re
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, validator

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _validate_optional_http_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return ""
    if not re.match(r"^https?://[^\s]+$", cleaned, re.IGNORECASE):
        raise ValueError("URL must start with http:// or https://")
    return cleaned


class UserRegister(BaseModel):
    email: str = Field(..., min_length=4, max_length=254)
    password: str = Field(..., min_length=6, max_length=128)
    full_name: str = Field(..., min_length=2, max_length=120)
    username: Optional[str] = None

    @validator("email")
    def validate_email_format(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("Please provide a valid email address.")
        return cleaned


class UserLogin(BaseModel):
    email: str
    password: str


class OnboardingPayload(BaseModel):
    college: str
    degree: str = "B.Tech Computer Science & Engineering"
    semester: int = Field(5, ge=1, le=8)
    graduation_year: int = 2027
    cgpa: float = Field(8.0, ge=0.0, le=10.0)
    interests: List[str] = []
    skills: List[Dict[str, Any]] = []
    target_role_id: Optional[str] = None
    target_timeline_weeks: int = Field(12, ge=4, le=52)
    hours_per_week: int = Field(12, ge=2, le=60)
    daily_learning_goal_mins: int = Field(60, ge=15, le=360)
    github_url: str = ""
    linkedin_url: str = ""
    bio: str = ""

    @validator("github_url", "linkedin_url")
    def validate_urls(cls, v: str) -> str:
        return _validate_optional_http_url(v) or ""


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    college: Optional[str] = None
    degree: Optional[str] = None
    semester: Optional[int] = None
    graduation_year: Optional[int] = None
    cgpa: Optional[float] = None
    bio: Optional[str] = None
    headline: Optional[str] = None
    target_role_id: Optional[str] = None
    target_timeline_weeks: Optional[int] = None
    hours_per_week: Optional[int] = None
    daily_learning_goal_mins: Optional[int] = None
    github_url: Optional[str] = None
    linkedin_url: Optional[str] = None
    interests: Optional[List[str]] = None

    @validator("github_url", "linkedin_url")
    def validate_urls(cls, v: Optional[str]) -> Optional[str]:
        return _validate_optional_http_url(v)


class SkillUpsert(BaseModel):
    skill_name: str
    category: str = "Technical"
    proficiency: int = Field(..., ge=0, le=100)


class DiscoveryAssessmentInput(BaseModel):
    interests: List[str] = []
    preferred_work_style: str = "building_systems"
    math_comfort: int = Field(3, ge=1, le=5)
    coding_comfort: int = Field(3, ge=1, le=5)
    design_comfort: int = Field(3, ge=1, le=5)
    collaboration_preference: str = "small_team"
    career_priority: str = "deep_engineering"
    problem_domain: str = "backend_scale"


class SelectTargetRoleInput(BaseModel):
    role_id: str
    regenerate_roadmap: bool = True


class RoadmapMilestoneUpdate(BaseModel):
    status: str = Field(..., regex="^(pending|in_progress|completed)$")


class RoadmapMilestoneCreate(BaseModel):
    title: str
    description: str
    phase: str = "Core Build"
    week_number: int = Field(1, ge=1, le=52)
    milestone_type: str = "project"
    skills_gained: List[str] = []
    estimated_hours: int = Field(6, ge=1, le=80)


class LearningProgressUpdate(BaseModel):
    resource_id: str
    status: str = Field(..., regex="^(not_started|in_progress|completed)$")
    minutes_logged: int = Field(0, ge=0, le=1000)


class QuizSubmission(BaseModel):
    topic: str
    answers: List[int]


class ProjectCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    tagline: str = Field("", max_length=240)
    description: str = Field(..., min_length=1, max_length=4000)
    difficulty: str = Field("Intermediate", regex="^(Beginner|Intermediate|Advanced)$")
    tech_stack: List[str] = []
    milestones: List[Dict[str, Any]] = []
    github_url: str = Field("", max_length=300)
    live_url: str = Field("", max_length=300)
    status: str = Field("in_progress", regex="^(planned|in_progress|completed)$")

    @validator("github_url", "live_url")
    def validate_urls(cls, v: str) -> str:
        return _validate_optional_http_url(v) or ""


class ProjectUpdate(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=160)
    tagline: Optional[str] = Field(None, max_length=240)
    description: Optional[str] = Field(None, min_length=1, max_length=4000)
    difficulty: Optional[str] = Field(None, regex="^(Beginner|Intermediate|Advanced)$")
    tech_stack: Optional[List[str]] = None
    milestones: Optional[List[Dict[str, Any]]] = None
    github_url: Optional[str] = Field(None, max_length=300)
    live_url: Optional[str] = Field(None, max_length=300)
    status: Optional[str] = Field(None, regex="^(planned|in_progress|completed)$")
    is_featured: Optional[bool] = None

    @validator("github_url", "live_url")
    def validate_urls(cls, v: Optional[str]) -> Optional[str]:
        return _validate_optional_http_url(v)


class OpportunityBookmarkInput(BaseModel):
    opportunity_id: str = Field(..., min_length=1, max_length=120)
    status: str = Field("saved", regex="^(saved|applied|interviewing|accepted|rejected)$")
    custom_pitch: Optional[str] = Field(None, max_length=4000)


class ResumeMatchInput(BaseModel):
    job_description: str = Field(..., min_length=1, max_length=10000)
    role_title: Optional[str] = Field(None, max_length=160)


class AgentChatInput(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)


class InterviewEvaluateInput(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)
    answer: str = Field(..., min_length=1, max_length=5000)
    context_type: str = Field("technical", max_length=80)
    project_id: Optional[str] = Field(None, max_length=120)


class InterviewFollowupInput(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)
    turn1_answer: str = Field(..., min_length=1, max_length=5000)
    context_type: str = Field("technical", max_length=80)
    project_id: Optional[str] = Field(None, max_length=120)


class InterviewSessionFinalizeInput(BaseModel):
    turn1_question: str = Field(..., min_length=1, max_length=1000)
    turn1_answer: str = Field(..., min_length=1, max_length=5000)
    turn2_question: str = Field(..., min_length=1, max_length=1000)
    turn2_answer: str = Field(..., min_length=1, max_length=5000)
    context_type: str = Field("technical", max_length=80)
    project_id: Optional[str] = Field(None, max_length=120)


class CareerSimulationInput(BaseModel):
    hours_per_week: int = Field(14, ge=2, le=50)
    extra_projects: int = Field(2, ge=0, le=6)
    extra_quizzes: int = Field(3, ge=0, le=8)
    target_role_id: Optional[str] = None


class GitHubVerifyInput(BaseModel):
    github_url: str = Field(..., min_length=1, max_length=300)

