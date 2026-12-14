from datetime import timezone
import datetime as dt
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import MistakeEntryOut, MistakeReviewRequest
from app.db.database import get_db
from app.db.models import MistakeEntry, User
from app.services.srs import next_review_date_for_stage

router = APIRouter(prefix="/journal", tags=["journal"])


@router.get("/mistakes", response_model=list[MistakeEntryOut])
async def list_mistakes(
    subject_id: int | None = Query(default=None),
    due_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[MistakeEntryOut]:
    stmt = select(MistakeEntry).where(MistakeEntry.user_id == current_user.id)
    if subject_id is not None:
        stmt = stmt.where(MistakeEntry.subject_id == subject_id)
    if due_only:
        today = dt.datetime.now(timezone.utc).date()
        stmt = stmt.where(MistakeEntry.resolved.is_(False), MistakeEntry.next_review_date <= today)
    stmt = stmt.order_by(MistakeEntry.resolved.asc(), MistakeEntry.next_review_date.asc(), MistakeEntry.id.desc())
    rows = (await db.execute(stmt)).scalars().all()
    return [MistakeEntryOut.model_validate(r) for r in rows]


@router.post("/mistakes/{mistake_id}/review", response_model=MistakeEntryOut)
async def review_mistake(
    mistake_id: int,
    payload: MistakeReviewRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MistakeEntryOut:
    res = await db.execute(
        select(MistakeEntry).where(
            MistakeEntry.id == mistake_id,
            MistakeEntry.user_id == current_user.id,
        )
    )
    entry = res.scalar_one_or_none()
    if entry is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Mistake entry not found")

    today = dt.datetime.now(timezone.utc).date()
    if payload.recalled_successfully:
        if entry.srs_stage >= 2:
            entry.srs_stage = 3
            entry.resolved = True
        else:
            entry.srs_stage += 1
            entry.next_review_date = next_review_date_for_stage(entry.srs_stage, today)
    else:
        entry.srs_stage = 0
        entry.resolved = False
        entry.next_review_date = next_review_date_for_stage(0, today)

    await db.commit()
    await db.refresh(entry)
    return MistakeEntryOut.model_validate(entry)
