from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class UserRegister(BaseModel):
    email: str = Field(..., min_length=4)
    password: str = Field(..., min_length=6)
    full_name: str = Field(..., min_length=2)
    username: Optional[str] = None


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
    title: str
    tagline: str = ""
    description: str
    difficulty: str = "Intermediate"
    tech_stack: List[str] = []
    milestones: List[Dict[str, Any]] = []
    github_url: str = ""
    live_url: str = ""
    status: str = "in_progress"


class ProjectUpdate(BaseModel):
    title: Optional[str] = None
    tagline: Optional[str] = None
    description: Optional[str] = None
    difficulty: Optional[str] = None
    tech_stack: Optional[List[str]] = None
    milestones: Optional[List[Dict[str, Any]]] = None
    github_url: Optional[str] = None
    live_url: Optional[str] = None
    status: Optional[str] = None
    is_featured: Optional[bool] = None


class OpportunityBookmarkInput(BaseModel):
    opportunity_id: str
    status: str = Field("saved", regex="^(saved|applied|interviewing|accepted|rejected)$")
    custom_pitch: Optional[str] = None


class ResumeMatchInput(BaseModel):
    job_description: str
    role_title: Optional[str] = None


class AgentChatInput(BaseModel):
    message: str = Field(..., min_length=1)


class InterviewEvaluateInput(BaseModel):
    question: str
    answer: str
    context_type: str = "technical"
    project_id: Optional[str] = None


class InterviewFollowupInput(BaseModel):
    question: str
    turn1_answer: str
    context_type: str = "technical"
    project_id: Optional[str] = None


class InterviewSessionFinalizeInput(BaseModel):
    turn1_question: str
    turn1_answer: str
    turn2_question: str
    turn2_answer: str
    context_type: str = "technical"
    project_id: Optional[str] = None


class CareerSimulationInput(BaseModel):
    hours_per_week: int = Field(14, ge=2, le=50)
    extra_projects: int = Field(2, ge=0, le=6)
    extra_quizzes: int = Field(3, ge=0, le=8)
    target_role_id: Optional[str] = None


class GitHubVerifyInput(BaseModel):
    github_url: str

