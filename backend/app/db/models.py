from datetime import date, datetime, timezone
from sqlalchemy import Boolean, Date, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255))
    full_name: Mapped[str] = mapped_column(String(120))
    education_level: Mapped[str] = mapped_column(String(120), default="High School")
    studying_focus: Mapped[str] = mapped_column(String(255), default="Core STEM Subjects")
    daily_goal_problems: Mapped[int] = mapped_column(Integer, default=2)
    daily_reminder_time: Mapped[str | None] = mapped_column(String(16), nullable=True, default="19:30:00")
    gemini_api_key: Mapped[str | None] = mapped_column(String(255), nullable=True)
    practice_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    practice_frequency: Mapped[str] = mapped_column(String(16), default="daily")
    practice_questions_count: Mapped[int] = mapped_column(Integer, default=2)
    practice_difficulty: Mapped[str] = mapped_column(String(24), default="adaptive")
    tutor_mode: Mapped[str] = mapped_column(String(32), default="socratic")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    subjects: Mapped[list["Subject"]] = relationship(back_populates="user", cascade="all, delete-orphan")


class Subject(Base):
    __tablename__ = "subjects"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(100))
    level_note: Mapped[str] = mapped_column(String(255), default="")
    color_hex: Mapped[str] = mapped_column(String(16), default="#2563EB")
    exam_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    cadence_frequency: Mapped[str] = mapped_column(String(16), default="daily")
    cadence_questions_count: Mapped[int] = mapped_column(Integer, default=2)
    practice_difficulty: Mapped[str] = mapped_column(String(24), default="adaptive")
    reminder_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    reminder_hour: Mapped[int] = mapped_column(Integer, default=19)
    reminder_minute: Mapped[int] = mapped_column(Integer, default=0)
    graph_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    diagnostic_completed: Mapped[bool] = mapped_column(Boolean, default=False)
    diagnostic_weak_topics_json: Mapped[str] = mapped_column(Text, default="[]")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    user: Mapped["User"] = relationship(back_populates="subjects")
    topics: Mapped[list["Topic"]] = relationship(back_populates="subject", cascade="all, delete-orphan")
    roadmap: Mapped[list["RoadmapMilestone"]] = relationship(back_populates="subject", cascade="all, delete-orphan")


class Topic(Base):
    __tablename__ = "topics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    mastery_score: Mapped[int] = mapped_column(Integer, default=30)

    subject: Mapped["Subject"] = relationship(back_populates="topics")


class RoadmapMilestone(Base):
    __tablename__ = "roadmap_milestones"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    phase_label: Mapped[str] = mapped_column(String(64), default="Phase 1")
    title: Mapped[str] = mapped_column(String(200))
    topic: Mapped[str] = mapped_column(String(120))
    target_window: Mapped[str] = mapped_column(String(64), default="Days 1-3")
    priority: Mapped[str] = mapped_column(String(32), default="core")
    why_needed: Mapped[str] = mapped_column(Text, default="")
    subtopics_json: Mapped[str] = mapped_column(Text, default="[]")
    resources_json: Mapped[str] = mapped_column(Text, default="[]")
    done: Mapped[bool] = mapped_column(Boolean, default=False)
    feynman_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    subject: Mapped["Subject"] = relationship(back_populates="roadmap")


class StudyMaterial(Base):
    __tablename__ = "study_materials"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    chunk_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class MaterialChunk(Base):
    __tablename__ = "material_chunks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    material_id: Mapped[int] = mapped_column(ForeignKey("study_materials.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    page_number: Mapped[int] = mapped_column(Integer, default=1)
    content: Mapped[str] = mapped_column(Text)
    embedding_json: Mapped[str] = mapped_column(Text)


class StudyAttempt(Base):
    __tablename__ = "study_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    concept_tag: Mapped[str] = mapped_column(String(120), default="General")
    problem_prompt: Mapped[str] = mapped_column(Text)
    ocr_raw_latex: Mapped[str] = mapped_column(Text, default="")
    verified_latex: Mapped[str] = mapped_column(Text)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False)
    mistake_type: Mapped[str] = mapped_column(String(64), default="none")
    pinpointed_step: Mapped[str] = mapped_column(Text, default="")
    socratic_hint: Mapped[str] = mapped_column(Text, default="")
    full_solution_latex: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class MistakeEntry(Base):
    __tablename__ = "mistake_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    attempt_id: Mapped[int | None] = mapped_column(ForeignKey("study_attempts.id", ondelete="SET NULL"), nullable=True)
    concept_tag: Mapped[str] = mapped_column(String(120), default="General")
    mistake_type: Mapped[str] = mapped_column(String(64))
    summary: Mapped[str] = mapped_column(Text)
    srs_stage: Mapped[int] = mapped_column(Integer, default=0)
    next_review_date: Mapped[date] = mapped_column(Date, index=True)
    resolved: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class ConceptMastery(Base):
    __tablename__ = "concept_masteries"
    __table_args__ = (UniqueConstraint("user_id", "subject_id", "concept_tag", name="uq_user_subject_concept"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    concept_tag: Mapped[str] = mapped_column(String(120))
    confidence_score: Mapped[float] = mapped_column(Float, default=0.3)
    feynman_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    last_summary: Mapped[str] = mapped_column(Text, default="")
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


class DailyActivity(Base):
    __tablename__ = "daily_activities"
    __table_args__ = (UniqueConstraint("user_id", "subject_id", "activity_date", name="uq_user_subject_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    subject_id: Mapped[int] = mapped_column(ForeignKey("subjects.id", ondelete="CASCADE"), index=True)
    activity_date: Mapped[date] = mapped_column(Date, index=True)
    effort_points: Mapped[int] = mapped_column(Integer, default=0)
    problems_solved: Mapped[int] = mapped_column(Integer, default=0)
    is_low_energy_save: Mapped[bool] = mapped_column(Boolean, default=False)
