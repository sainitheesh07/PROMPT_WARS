export interface User {
  id: string;
  email: string;
  username: string;
  full_name: string;
  is_demo: number;
  created_at: string;
}

export interface StudentProfile {
  user_id: string;
  college: string;
  degree: string;
  semester: number;
  graduation_year: number;
  cgpa: number;
  bio: string;
  headline: string;
  target_role_id: string;
  target_timeline_weeks: number;
  hours_per_week: number;
  interests: string[];
  career_personality: Record<string, any>;
  github_url: string;
  linkedin_url: string;
  portfolio_slug: string;
  onboarding_completed: number;
  daily_learning_goal_mins: number;
  streak_days: number;
}

export interface UserSkill {
  id: string;
  skill_name: string;
  category: string;
  proficiency: number;
  verified: number;
  source: string;
}

export interface SkillGap {
  skill_name: string;
  category: string;
  current: number;
  target: number;
  gap: number;
  verified: boolean;
  status: "mastered" | "developing" | "gap";
}

export interface PulseDimension {
  key: string;
  label: string;
  score: number;
  weight: string;
  explanation: string;
}

export interface NextBestMove {
  action_title: string;
  reason: string;
  why_it_matters: string;
  expected_outcome: string;
  route: string;
  cta_label: string;
  impact_points: string;
}

export interface CareerPulse {
  overall_score: number;
  target_role: { id: string; title: string; category: string };
  dimensions: PulseDimension[];
  skill_gaps: SkillGap[];
  next_best_move: NextBestMove;
}

export interface CareerRoleMatch {
  role_id: string;
  title: string;
  category: string;
  tagline: string;
  compatibility_score: number;
  skill_coverage: number;
  demand_level: string;
  growth_outlook: string;
  typical_entry_comp: string;
  day_in_life: string;
  why_it_fits: string;
  strong_skills: string[];
  missing_skills: string[];
  skill_gaps: SkillGap[];
}

export interface RoadmapMilestone {
  id: string;
  role_id: string;
  phase: string;
  week_number: number;
  title: string;
  description: string;
  milestone_type: string;
  prerequisites: string[];
  skills_gained: string[];
  estimated_hours: number;
  status: "pending" | "in_progress" | "completed";
  completed_at?: string | null;
}

export interface LearningResource {
  id: string;
  title: string;
  provider: string;
  url: string;
  topic: string;
  skill_name: string;
  difficulty: string;
  resource_type: string;
  estimated_hours: number;
  summary: string;
  status: "not_started" | "in_progress" | "completed";
  minutes_logged: number;
  recommended_for_gap: boolean;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
}

export interface ProjectItem {
  id: string;
  title: string;
  tagline: string;
  description: string;
  difficulty: string;
  tech_stack: string[];
  milestones: ProjectMilestone[];
  github_url: string;
  live_url: string;
  status: string;
  ai_score?: number | null;
  ai_feedback?: {
    score: number;
    rubric: { completeness: number; relevance: number; technical_complexity: number };
    strengths: string[];
    improvements: string[];
    verified_badges: string[];
    summary: string;
    ai_reviewer_note?: string;
  } | null;
  verified_badges: string[];
  is_featured: number;
}

export interface OpportunityItem {
  id: string;
  title: string;
  organization: string;
  category: string;
  source_type: string;
  location: string;
  eligibility: string;
  deadline: string;
  stipend: string;
  url: string;
  required_skills: string[];
  description: string;
  is_job: boolean;
  bookmark_status?: string | null;
  custom_pitch?: string;
  match: {
    match_score: number;
    eligible: boolean;
    eligibility_notes: string[];
    matched_skills: { skill: string; proficiency: number; verified: boolean }[];
    missing_skills: { skill: string; current: number }[];
    fit_summary: string;
  };
}

export interface AgentAction {
  label: string;
  type: "navigate" | "add_milestone";
  route?: string;
  payload?: {
    title: string;
    description: string;
    phase: string;
    week_number: number;
    milestone_type?: string;
    skills_gained?: string[];
    estimated_hours?: number;
  };
}

export interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  metadata?: {
    suggested_actions?: AgentAction[];
  };
  created_at: string;
}

export interface AIStatus {
  provider: string;
  model: string;
  mode: string;
  label: string;
  fallback_reason?: string | null;
}

export interface ActivityEvent {
  id: string;
  event_type: string;
  title: string;
  delta_score: number;
  pulse_snapshot: number;
  created_at: string;
}

export interface DashboardPulseResponse {
  user: User;
  profile: StudentProfile;
  career_pulse: CareerPulse;
  stats: {
    milestones_completed: number;
    milestones_total: number;
    projects_count: number;
    verified_projects: number;
    verified_skills: number;
    total_skills: number;
    bookmarks_count: number;
    streak_days: number;
  };
  recent_activity: ActivityEvent[];
  ai_status: AIStatus;
}

export interface QuizAttempt {
  id: string;
  topic: string;
  skill_name: string;
  score: number;
  total_questions: number;
  passed: number;
  created_at: string;
}

export interface AnalyticsOverviewResponse {
  career_pulse: CareerPulse;
  readiness_trend: { date: string; label: string; score: number }[];
  category_breakdown: { category: string; avg_proficiency: number }[];
  skill_gaps: SkillGap[];
  learning_minutes: number;
  quiz_attempts: QuizAttempt[];
  milestones_by_status: { completed: number; in_progress: number; pending: number };
}

export interface CareerSimulationResponse {
  starting_pulse: number;
  six_month_simulated: number;
  pulse_delta_6m: number;
  crosses_80_week: number | null;
  timeline: { week: string; baseline_pulse: number; simulated_pulse: number }[];
  opportunity_unlocks: {
    id: string;
    title: string;
    current_match: number;
    unlock_week: number;
    status: string;
  }[];
}

export interface ProfileResponse {
  user: User;
  profile: StudentProfile;
  skills: UserSkill[];
  projects: ProjectItem[];
  career_pulse: CareerPulse;
}

export interface IdentityAuditResponse {
  linkedin_suggestions: string[];
  github_evaluation: { recommendations: string[] };
}

export interface JDMatchResponse {
  match_score: number;
  matched_keywords: string[];
  missing_keywords: string[];
  suggestions: string[];
}

export interface PublicPortfolioResponse {
  user: User;
  profile: StudentProfile;
  skills: UserSkill[];
  projects: ProjectItem[];
  verified_badges: string[];
  career_pulse_score: number;
}

export interface ProjectBlueprint {
  title: string;
  tagline: string;
  description: string;
  difficulty: string;
  tech_stack: string[];
  milestones: string[];
  already_started?: boolean;
}

export interface GitHubInspectionResult {
  verified: boolean;
  source: string;
  full_name?: string;
  stars?: number;
  languages?: string[];
  signals?: { has_readme?: boolean; has_tests?: boolean; has_docker?: boolean };
  reason?: string;
}

export interface SkillQuizQuestion {
  q: string;
  options: string[];
}

export interface SkillQuiz {
  topic: string;
  skill_name: string;
  question_count: number;
  questions: SkillQuizQuestion[];
}

export interface QuizSubmitResult {
  score: number;
  total: number;
  passed: boolean;
  review: { is_correct: boolean; explanation: string }[];
  career_pulse: CareerPulse;
}

export interface InterviewQuestion {
  id: string;
  type: string;
  question: string;
  focus_area: string;
  project_id?: string;
  project_title?: string;
}

export interface InterviewPrepResponse {
  project_questions: InterviewQuestion[];
  role_questions: InterviewQuestion[];
  behavioral_questions: InterviewQuestion[];
}

export interface InterviewSessionItem {
  id: string;
  context_type: string;
  final_score: number;
  verdict: string;
  created_at: string;
}

export interface InterviewFinalReport {
  final_score: number;
  verdict: string;
  feedback: {
    strengths: string[];
    improvements: string[];
  };
}
