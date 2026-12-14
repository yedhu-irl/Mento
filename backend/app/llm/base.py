from abc import ABC, abstractmethod
from pydantic import BaseModel


class OcrExtractResult(BaseModel):
    latex: str
    plain_text: str
    confidence: float
    provider_mode: str = "gemini"


class DailyProblemResult(BaseModel):
    problem_title: str
    problem_prompt: str
    problem_latex: str
    topic_tag: str
    difficulty: str
    citations: list[str] = []


class GradeFeedbackResult(BaseModel):
    is_correct: bool
    mistake_type: str
    pinpointed_step: str
    socratic_hint: str
    feynman_prompt: str
    full_solution_latex: str
    effort_points: int
    citations: list[str] = []


class FeynmanEvalResult(BaseModel):
    passed: bool
    clarity_score: int
    detected_gaps: list[str]
    follow_up_question: str
    refined_takeaway: str
    citations: list[str] = []


class CurriculumSubjectItem(BaseModel):
    name: str
    syllabus_summary: str
    topics: list[str]


class CurriculumSplitResult(BaseModel):
    subjects: list[CurriculumSubjectItem]


class DiagnosticMcqItem(BaseModel):
    topic: str
    category: str = "core_concept"  # "prerequisite" | "core_concept"
    why_it_matters: str = ""
    question: str
    options: list[str]
    correct_index: int


class DiagnosticMcqListResult(BaseModel):
    questions: list[DiagnosticMcqItem]


class RoadmapSubtopicItem(BaseModel):
    title: str
    done: bool = False


class RoadmapResourceItem(BaseModel):
    title: str
    kind: str  # "youtube" | "article" | "exercise"
    url: str
    note: str = ""


class StudyPlanStepItem(BaseModel):
    phase_label: str = "Phase 1"
    title: str
    topic: str
    target_window: str
    priority: str  # "foundation_gap" | "weak_spot" | "core" | "review"
    why_needed: str = ""
    subtopics: list[RoadmapSubtopicItem] = []
    resources: list[RoadmapResourceItem] = []


class StudyPlanGenResult(BaseModel):
    steps: list[StudyPlanStepItem]


class LLMClient(ABC):
    """Provider-agnostic interface for Mento AI capabilities."""

    @abstractmethod
    async def extract_handwriting(self, image_bytes: bytes, mime_type: str) -> OcrExtractResult:
        ...

    @abstractmethod
    async def embed_texts(self, texts: list[str]) -> list[list[float]]:
        ...

    @abstractmethod
    async def generate_daily_problem(
        self,
        subject_name: str,
        education_level: str,
        level_note: str,
        recent_mistakes: list[str],
        due_srs_concepts: list[str] | None = None,
        rag_chunks: list[str] | None = None,
        difficulty_mode: str = "adaptive",
        weak_topics: list[str] | None = None,
        topic_mastery_summary: str = "",
    ) -> DailyProblemResult:
        ...

    @abstractmethod
    async def grade_verified_solution(
        self,
        subject_name: str,
        problem_prompt: str,
        verified_latex: str,
        education_level: str,
        tutor_mode: str,
        rag_chunks: list[str] | None = None,
    ) -> GradeFeedbackResult:
        ...

    @abstractmethod
    async def evaluate_feynman(
        self,
        subject_name: str,
        concept_tag: str,
        feynman_prompt: str,
        student_explanation: str,
        education_level: str,
        rag_chunks: list[str] | None = None,
    ) -> FeynmanEvalResult:
        ...

    @abstractmethod
    async def split_curriculum(
        self,
        raw_text: str,
        education_level: str,
    ) -> CurriculumSplitResult:
        ...

    @abstractmethod
    async def generate_diagnostic_mcqs(
        self,
        subject_name: str,
        syllabus_summary: str,
        topics: list[str],
        rag_chunks: list[str] | None = None,
    ) -> DiagnosticMcqListResult:
        ...

    @abstractmethod
    async def generate_study_plan_and_roadmap(
        self,
        subject_name: str,
        syllabus_summary: str,
        weak_topics: list[str],
        topics: list[str],
        rag_chunks: list[str] | None = None,
    ) -> StudyPlanGenResult:
        ...
