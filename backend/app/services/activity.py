from datetime import date, timezone
import datetime as dt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import DailyActivity, Topic


async def add_daily_effort(
    db: AsyncSession,
    user_id: int,
    subject_id: int,
    effort_delta: int,
    problems_delta: int = 0,
    low_energy: bool = False,
) -> DailyActivity:
    """Upsert today's DailyActivity row so every study interaction updates the heatmap."""
    today: date = dt.datetime.now(timezone.utc).date()
    res = await db.execute(
        select(DailyActivity).where(
            DailyActivity.user_id == user_id,
            DailyActivity.subject_id == subject_id,
            DailyActivity.activity_date == today,
        )
    )
    act = res.scalar_one_or_none()
    if act is None:
        act = DailyActivity(
            user_id=user_id,
            subject_id=subject_id,
            activity_date=today,
            effort_points=max(1, effort_delta),
            problems_solved=max(0, problems_delta),
            is_low_energy_save=low_energy,
        )
        db.add(act)
    else:
        act.effort_points += max(0, effort_delta)
        act.problems_solved += max(0, problems_delta)
        if not low_energy and effort_delta > 0:
            act.is_low_energy_save = False
    return act


async def adjust_topic_mastery(
    db: AsyncSession,
    subject_id: int,
    topic_name: str,
    delta: int,
    floor_score: int = 10,
) -> None:
    """Adjust matching Topic.mastery_score (case-insensitive substring match) cleanly."""
    needle = topic_name.strip().lower()
    if not needle:
        return
    res = await db.execute(select(Topic).where(Topic.subject_id == subject_id))
    topics = res.scalars().all()
    matched = [
        t
        for t in topics
        if t.name.lower() == needle or needle in t.name.lower() or t.name.lower() in needle
    ]
    if not matched and topics:
        matched = [min(topics, key=lambda t: t.mastery_score)]
    for t in matched:
        t.mastery_score = max(floor_score, min(100, t.mastery_score + delta))
