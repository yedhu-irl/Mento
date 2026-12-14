from datetime import date, timedelta, timezone
import datetime as dt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ConceptMastery, MistakeEntry

SRS_INTERVAL_DAYS = {0: 1, 1: 3, 2: 7}


def next_review_date_for_stage(stage: int, base_date: date | None = None) -> date:
    today = base_date or dt.datetime.now(timezone.utc).date()
    days = SRS_INTERVAL_DAYS.get(stage, 7)
    return today + timedelta(days=days)


async def record_attempt_learning_state(
    db: AsyncSession,
    user_id: int,
    subject_id: int,
    attempt_id: int,
    concept_tag: str,
    is_correct: bool,
    mistake_type: str,
    summary: str,
) -> None:
    """Update ConceptMastery and log MistakeEntry into 1/3/7-day SRS queue when wrong."""
    today = dt.datetime.now(timezone.utc).date()

    mastery_res = await db.execute(
        select(ConceptMastery).where(
            ConceptMastery.user_id == user_id,
            ConceptMastery.subject_id == subject_id,
            ConceptMastery.concept_tag == concept_tag,
        )
    )
    mastery = mastery_res.scalar_one_or_none()
    if mastery is None:
        mastery = ConceptMastery(
            user_id=user_id,
            subject_id=subject_id,
            concept_tag=concept_tag,
            confidence_score=0.65 if is_correct else 0.25,
            last_summary=summary,
        )
        db.add(mastery)
    else:
        delta = 0.15 if is_correct else -0.15
        mastery.confidence_score = max(0.1, min(1.0, mastery.confidence_score + delta))
        mastery.last_summary = summary

    if not is_correct:
        mistake = MistakeEntry(
            user_id=user_id,
            subject_id=subject_id,
            attempt_id=attempt_id,
            concept_tag=concept_tag,
            mistake_type=mistake_type if mistake_type != "none" else "conceptual_gap",
            summary=summary,
            srs_stage=0,
            next_review_date=next_review_date_for_stage(0, today),
            resolved=False,
        )
        db.add(mistake)
