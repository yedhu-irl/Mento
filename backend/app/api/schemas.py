from datetime import date, datetime
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    full_name: str = Field(min_length=1, max_length=120)
    education_level: str = "High School"
    studying_focus: str = "Core STEM Subjects"
    daily_goal_problems: int = Field(default=2, ge=1, le=20)
    gemini_api_key: str | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdateRequest(BaseModel):
    full_name: str | None = None
    email: EmailStr | None = None
    education_level: str | None = None
    studying_focus: str | None = None
    daily_reminder_time: str | None = None
    gemini_api_key: str | None = None
    clear_api_key: bool = False
    practice_enabled: bool | None = None
    practice_frequency: str | None = None
    practice_questions_count: int | None = Field(default=None, ge=1, le=10)
    practice_difficulty: str | None = None


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    education_level: str
    studying_focus: str = "Core STEM Subjects"
    daily_goal_problems: int
    daily_reminder_time: str | None = "19:30:00"
    tutor_mode: str
    has_api_key: bool = False
    api_key_masked: str | None = None
    practice_enabled: bool = False
    practice_frequency: str = "daily"
    practice_questions_count: int = 2
    practice_difficulty: str = "adaptive"

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class TopicOut(BaseModel):
    id: int
    name: str
    mastery_score: int

    model_config = {"from_attributes": True}


class TopicCreateRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    mastery_score: int = Field(default=30, ge=0, le=100)


class RoadmapSubtopicOut(BaseModel):
    title: str
    done: bool = False


class RoadmapResourceOut(BaseModel):
    title: str
    kind: str
    url: str
    note: str = ""


class RoadmapMilestoneOut(BaseModel):
    id: int
    subject_id: int
    phase_label: str = "Phase 1"
    title: str
    topic: str
    target_window: str
    priority: str
    why_needed: str = ""
    subtopics: list[RoadmapSubtopicOut] = []
    resources: list[RoadmapResourceOut] = []
    done: bool
    feynman_verified: bool


class StudyMaterialOut(BaseModel):
    id: int
    subject_id: int
    filename: str
    chunk_count: int
    created_at: datetime

    model_config = {"from_attributes": True}


class SubjectCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    level_note: str = ""
    color_hex: str = "#2563EB"
    exam_date: str | None = None
    cadence_frequency: str = "daily"
    cadence_questions_count: int = Field(default=2, ge=1, le=10)
    practice_difficulty: str = "adaptive"
    reminder_enabled: bool = False
    reminder_hour: int = Field(default=19, ge=0, le=23)
    reminder_minute: int = Field(default=0, ge=0, le=59)
    graph_enabled: bool = True
    initial_topics: list[str] = []


class SubjectUpdate(BaseModel):
    name: str | None = None
    level_note: str | None = None
    color_hex: str | None = None
    exam_date: str | None = None
    cadence_frequency: str | None = None
    cadence_questions_count: int | None = Field(default=None, ge=1, le=10)
    practice_difficulty: str | None = None
    reminder_enabled: bool | None = None
    reminder_hour: int | None = Field(default=None, ge=0, le=23)
    reminder_minute: int | None = Field(default=None, ge=0, le=59)
    graph_enabled: bool | None = None


class SubjectOut(BaseModel):
    id: int
    name: str
    level_note: str
    color_hex: str
    exam_date: str | None = None
    cadence_frequency: str = "daily"
    cadence_questions_count: int = 2
    practice_difficulty: str = "adaptive"
    reminder_enabled: bool
    reminder_hour: int
    reminder_minute: int
    graph_enabled: bool
    diagnostic_completed: bool = False
    diagnostic_weak_topics: list[str] = []
    topics: list[TopicOut] = []
    materials: list[StudyMaterialOut] = []
    roadmap: list[RoadmapMilestoneOut] = []

    model_config = {"from_attributes": True}


class CurriculumSplitRequest(BaseModel):
    raw_text: str = Field(min_length=1)


class PlanRequest(BaseModel):
    weak_topics: list[str] = []
    skipped_diagnostic: bool = False


class PlanStepSave(BaseModel):
    phase_label: str = "Phase 1"
    title: str
    topic: str
    target_window: str = "Days 1-3"
    priority: str = "core"
    why_needed: str = ""
    subtopics: list[RoadmapSubtopicOut] = []
    resources: list[RoadmapResourceOut] = []


class SaveRoadmapRequest(BaseModel):
    weak_topics: list[str] = []
    steps: list[PlanStepSave]


class DiagnosticSubmitRequest(BaseModel):
    weak_topics: list[str] = []
    strong_topics: list[str] = []


class UpdateMilestoneRequest(BaseModel):
    done: bool | None = None
    feynman_verified: bool | None = None
    subtopics: list[RoadmapSubtopicOut] | None = None


class GradeRequest(BaseModel):
    subject_id: int
    concept_tag: str = "General"
    problem_prompt: str
    ocr_raw_latex: str = ""
    verified_latex: str = Field(min_length=1)


class GradeResponse(BaseModel):
    attempt_id: int
    is_correct: bool
    mistake_type: str
    pinpointed_step: str
    socratic_hint: str
    feynman_prompt: str
    full_solution_latex: str
    effort_points: int
    citations: list[str] = []


class FeynmanEvalRequest(BaseModel):
    subject_id: int
    concept_tag: str = "General"
    feynman_prompt: str
    student_explanation: str = Field(min_length=3)


class FeynmanEvalResponse(BaseModel):
    passed: bool
    clarity_score: int
    detected_gaps: list[str]
    follow_up_question: str
    refined_takeaway: str
    citations: list[str] = []


class MistakeEntryOut(BaseModel):
    id: int
    subject_id: int
    concept_tag: str
    mistake_type: str
    summary: str
    srs_stage: int
    next_review_date: date
    resolved: bool

    model_config = {"from_attributes": True}


class MistakeReviewRequest(BaseModel):
    recalled_successfully: bool


class ActivityLogRequest(BaseModel):
    subject_id: int
    problems_delta: int = Field(default=1, ge=0, le=20)
    low_energy: bool = False


class ActivityLogItemOut(BaseModel):
    id: int
    subject_id: int
    subject_name: str
    subject_color_hex: str
    activity_date: date
    problems_solved: int
    is_low_energy_save: bool
    intensity_level: int


class HeatmapCellSubjectOut(BaseModel):
    subject_id: int
    name: str
    color_hex: str
    problems_solved: int
    is_low_energy_save: bool


class HeatmapCell(BaseModel):
    date: date
    effort_points: int
    problems_solved: int
    level: int
    is_low_energy_save: bool = False
    subjects: list[HeatmapCellSubjectOut] = []


class HeatmapResponse(BaseModel):
    subject_id: int | None
    accent_color: str = "#16A34A"
    total_days: int
    current_streak: int
    longest_streak: int = 0
    total_problems_solved: int
    active_days: int = 0
    low_energy_saves: int = 0
    this_week_problems: int = 0
    cells: list[HeatmapCell]
