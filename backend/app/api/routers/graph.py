from datetime import date, timedelta, timezone
import datetime as dt
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import (
    ActivityLogItemOut,
    ActivityLogRequest,
    HeatmapCell,
    HeatmapCellSubjectOut,
    HeatmapResponse,
)
from app.db.database import get_db
from app.db.models import DailyActivity, Subject, User

router = APIRouter(prefix="/graph", tags=["graph"])


def _effort_to_level(points: int) -> int:
    if points <= 0:
        return 0
    if points <= 2:
        return 1
    if points <= 5:
        return 2
    if points <= 9:
        return 3
    return 4


@router.post("/activity", response_model=ActivityLogItemOut, status_code=status.HTTP_201_CREATED)
async def log_study_activity(
    payload: ActivityLogRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ActivityLogItemOut:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == payload.subject_id, Subject.user_id == current_user.id)
    )
    subject = sub_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    today: date = dt.datetime.now(timezone.utc).date()
    existing_res = await db.execute(
        select(DailyActivity).where(
            DailyActivity.user_id == current_user.id,
            DailyActivity.subject_id == subject.id,
            DailyActivity.activity_date == today,
        )
    )
    act = existing_res.scalar_one_or_none()
    added_effort = 1 if payload.low_energy else max(1, payload.problems_delta * 2)
    added_solved = 0 if payload.low_energy else payload.problems_delta

    if act is None:
        act = DailyActivity(
            user_id=current_user.id,
            subject_id=subject.id,
            activity_date=today,
            effort_points=added_effort,
            problems_solved=added_solved,
            is_low_energy_save=payload.low_energy,
        )
        db.add(act)
    else:
        act.effort_points += added_effort
        act.problems_solved += added_solved
        if not payload.low_energy:
            act.is_low_energy_save = False

    await db.commit()
    await db.refresh(act)
    return ActivityLogItemOut(
        id=act.id,
        subject_id=subject.id,
        subject_name=subject.name,
        subject_color_hex=subject.color_hex,
        activity_date=act.activity_date,
        problems_solved=act.problems_solved,
        is_low_energy_save=act.is_low_energy_save,
        intensity_level=_effort_to_level(act.effort_points),
    )


@router.get("/activity", response_model=list[ActivityLogItemOut])
async def list_recent_activity(
    subject_id: int | None = Query(default=None),
    limit: int = Query(default=25, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ActivityLogItemOut]:
    stmt = (
        select(DailyActivity, Subject)
        .join(Subject, DailyActivity.subject_id == Subject.id)
        .where(DailyActivity.user_id == current_user.id)
        .order_by(DailyActivity.activity_date.desc(), DailyActivity.id.desc())
        .limit(limit)
    )
    if subject_id is not None:
        stmt = stmt.where(DailyActivity.subject_id == subject_id)

    rows = (await db.execute(stmt)).all()
    return [
        ActivityLogItemOut(
            id=act.id,
            subject_id=subj.id,
            subject_name=subj.name,
            subject_color_hex=subj.color_hex,
            activity_date=act.activity_date,
            problems_solved=act.problems_solved,
            is_low_energy_save=act.is_low_energy_save,
            intensity_level=_effort_to_level(act.effort_points),
        )
        for act, subj in rows
    ]


@router.get("/heatmap", response_model=HeatmapResponse)
async def get_heatmap(
    subject_id: int | None = Query(default=None),
    days: int = Query(default=112, ge=7, le=365),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> HeatmapResponse:
    today: date = dt.datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=days - 1)

    stmt = (
        select(DailyActivity, Subject)
        .join(Subject, DailyActivity.subject_id == Subject.id)
        .where(
            DailyActivity.user_id == current_user.id,
            DailyActivity.activity_date >= start_date,
        )
    )
    if subject_id is not None:
        stmt = stmt.where(DailyActivity.subject_id == subject_id)

    rows = (await db.execute(stmt)).all()

    by_day: dict[date, list[tuple[DailyActivity, Subject]]] = {}
    for act, subj in rows:
        by_day.setdefault(act.activity_date, []).append((act, subj))

    accent_color = "#16A34A"
    if subject_id is not None:
        sub_res = await db.execute(select(Subject.color_hex).where(Subject.id == subject_id, Subject.user_id == current_user.id))
        found = sub_res.scalar_one_or_none()
        if found:
            accent_color = found

    cells: list[HeatmapCell] = []
    total_solved = 0
    active_days = 0
    low_energy_saves = 0
    this_week_problems = 0
    longest_streak = 0
    running_streak = 0

    for offset in range(days):
        day = start_date + timedelta(days=offset)
        day_entries = by_day.get(day, [])
        points = sum(a.effort_points for a, _ in day_entries)
        solved = sum(a.problems_solved for a, _ in day_entries)
        is_low = len(day_entries) > 0 and solved == 0 and any(a.is_low_energy_save for a, _ in day_entries)
        level = _effort_to_level(points)

        if points > 0:
            active_days += 1
            running_streak += 1
            longest_streak = max(longest_streak, running_streak)
        else:
            running_streak = 0
        if is_low:
            low_energy_saves += 1
        total_solved += solved
        if offset >= days - 7:
            this_week_problems += solved

        cells.append(
            HeatmapCell(
                date=day,
                effort_points=points,
                problems_solved=solved,
                level=level,
                is_low_energy_save=is_low,
                subjects=[
                    HeatmapCellSubjectOut(
                        subject_id=s.id,
                        name=s.name,
                        color_hex=s.color_hex,
                        problems_solved=a.problems_solved,
                        is_low_energy_save=a.is_low_energy_save,
                    )
                    for a, s in day_entries
                ],
            )
        )

    streak = 0
    cursor = today
    while by_day.get(cursor):
        if sum(a.effort_points for a, _ in by_day[cursor]) > 0:
            streak += 1
            cursor -= timedelta(days=1)
        else:
            break

    return HeatmapResponse(
        subject_id=subject_id,
        accent_color=accent_color,
        total_days=days,
        current_streak=streak,
        longest_streak=longest_streak,
        total_problems_solved=total_solved,
        active_days=active_days,
        low_energy_saves=low_energy_saves,
        this_week_problems=this_week_problems,
        cells=cells,
    )
