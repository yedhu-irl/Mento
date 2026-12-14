from collections.abc import AsyncGenerator
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

engine = create_async_engine(settings.database_url, echo=False, future=True)
AsyncSessionLocal = async_sessionmaker(engine, expire_on_commit=False, class_=AsyncSession)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionLocal() as session:
        yield session


async def _ensure_sqlite_columns(conn, table: str, columns: dict[str, str]) -> None:
    cols = (await conn.execute(text(f"PRAGMA table_info({table})"))).fetchall()
    existing = {row[1] for row in cols}
    if not existing:
        return
    for name, ddl in columns.items():
        if name not in existing:
            await conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))


async def init_db() -> None:
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        if settings.database_url.startswith("sqlite"):
            await _ensure_sqlite_columns(
                conn,
                "users",
                {
                    "studying_focus": "VARCHAR(255) DEFAULT 'Core STEM Subjects'",
                    "daily_reminder_time": "VARCHAR(16) DEFAULT '19:30:00'",
                    "gemini_api_key": "VARCHAR(255)",
                    "practice_enabled": "BOOLEAN DEFAULT 0",
                    "practice_frequency": "VARCHAR(16) DEFAULT 'daily'",
                    "practice_questions_count": "INTEGER DEFAULT 2",
                    "practice_difficulty": "VARCHAR(24) DEFAULT 'adaptive'",
                },
            )
            await _ensure_sqlite_columns(
                conn,
                "subjects",
                {
                    "exam_date": "VARCHAR(32)",
                    "cadence_frequency": "VARCHAR(16) DEFAULT 'daily'",
                    "cadence_questions_count": "INTEGER DEFAULT 2",
                    "practice_difficulty": "VARCHAR(24) DEFAULT 'adaptive'",
                    "diagnostic_completed": "BOOLEAN DEFAULT 0",
                    "diagnostic_weak_topics_json": "TEXT DEFAULT '[]'",
                },
            )
            await _ensure_sqlite_columns(
                conn,
                "roadmap_milestones",
                {
                    "phase_label": "VARCHAR(64) DEFAULT 'Phase 1'",
                    "why_needed": "TEXT DEFAULT ''",
                    "subtopics_json": "TEXT DEFAULT '[]'",
                },
            )
            await _ensure_sqlite_columns(
                conn,
                "study_attempts",
                {"concept_tag": "VARCHAR(120) DEFAULT 'General'"},
            )
            await _ensure_sqlite_columns(
                conn,
                "daily_activities",
                {"is_low_energy_save": "BOOLEAN DEFAULT 0"},
            )
