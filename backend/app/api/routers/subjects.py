import json
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import (
    RoadmapMilestoneOut,
    RoadmapResourceOut,
    RoadmapSubtopicOut,
    StudyMaterialOut,
    SubjectCreate,
    SubjectOut,
    SubjectUpdate,
    TopicCreateRequest,
    TopicOut,
)
from app.db.database import get_db
from app.db.models import RoadmapMilestone, StudyMaterial, Subject, Topic, User

router = APIRouter(prefix="/subjects", tags=["subjects"])


async def serialize_subject(db: AsyncSession, subject: Subject) -> SubjectOut:
    topics_res = await db.execute(select(Topic).where(Topic.subject_id == subject.id).order_by(Topic.id.asc()))
    mats_res = await db.execute(
        select(StudyMaterial).where(StudyMaterial.subject_id == subject.id).order_by(StudyMaterial.id.desc())
    )
    rm_res = await db.execute(
        select(RoadmapMilestone).where(RoadmapMilestone.subject_id == subject.id).order_by(RoadmapMilestone.id.asc())
    )

    weak_topics: list[str] = []
    try:
        weak_topics = json.loads(subject.diagnostic_weak_topics_json or "[]")
    except Exception:
        weak_topics = []

    roadmap_out: list[RoadmapMilestoneOut] = []
    for rm in rm_res.scalars().all():
        try:
            resources = [RoadmapResourceOut(**r) for r in json.loads(rm.resources_json or "[]")]
        except Exception:
            resources = []
        try:
            subtopics = [RoadmapSubtopicOut(**st) for st in json.loads(rm.subtopics_json or "[]")]
        except Exception:
            subtopics = []
        roadmap_out.append(
            RoadmapMilestoneOut(
                id=rm.id,
                subject_id=rm.subject_id,
                phase_label=rm.phase_label or "Phase 1",
                title=rm.title,
                topic=rm.topic,
                target_window=rm.target_window,
                priority=rm.priority,
                why_needed=rm.why_needed or "",
                subtopics=subtopics,
                resources=resources,
                done=rm.done,
                feynman_verified=rm.feynman_verified,
            )
        )

    return SubjectOut(
        id=subject.id,
        name=subject.name,
        level_note=subject.level_note,
        color_hex=subject.color_hex,
        exam_date=subject.exam_date,
        cadence_frequency=subject.cadence_frequency,
        cadence_questions_count=subject.cadence_questions_count,
        practice_difficulty=subject.practice_difficulty or "adaptive",
        reminder_enabled=subject.reminder_enabled,
        reminder_hour=subject.reminder_hour,
        reminder_minute=subject.reminder_minute,
        graph_enabled=subject.graph_enabled,
        diagnostic_completed=subject.diagnostic_completed,
        diagnostic_weak_topics=weak_topics,
        topics=[TopicOut.model_validate(t) for t in topics_res.scalars().all()],
        materials=[StudyMaterialOut.model_validate(m) for m in mats_res.scalars().all()],
        roadmap=roadmap_out,
    )


@router.get("", response_model=list[SubjectOut])
async def list_subjects(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[SubjectOut]:
    result = await db.execute(
        select(Subject).where(Subject.user_id == current_user.id).order_by(Subject.id.asc())
    )
    subjects = result.scalars().all()
    return [await serialize_subject(db, s) for s in subjects]


@router.post("", response_model=SubjectOut, status_code=status.HTTP_201_CREATED)
async def create_subject(
    payload: SubjectCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubjectOut:
    subject = Subject(
        user_id=current_user.id,
        name=payload.name.strip(),
        level_note=payload.level_note.strip(),
        color_hex=payload.color_hex,
        exam_date=payload.exam_date,
        cadence_frequency=payload.cadence_frequency,
        cadence_questions_count=payload.cadence_questions_count,
        practice_difficulty=payload.practice_difficulty,
        reminder_enabled=payload.reminder_enabled,
        reminder_hour=payload.reminder_hour,
        reminder_minute=payload.reminder_minute,
        graph_enabled=payload.graph_enabled,
    )
    db.add(subject)
    await db.flush()

    for topic_name in payload.initial_topics:
        cleaned = topic_name.strip()
        if cleaned:
            db.add(Topic(subject_id=subject.id, name=cleaned, mastery_score=30))

    await db.commit()
    await db.refresh(subject)
    return await serialize_subject(db, subject)


@router.patch("/{subject_id}", response_model=SubjectOut)
async def update_subject(
    subject_id: int,
    payload: SubjectUpdate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubjectOut:
    result = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = result.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(subject, field, value)

    await db.commit()
    await db.refresh(subject)
    return await serialize_subject(db, subject)


@router.delete("/{subject_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_subject(
    subject_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    result = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = result.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")
    await db.delete(subject)
    await db.commit()


@router.post("/{subject_id}/topics", response_model=TopicOut, status_code=status.HTTP_201_CREATED)
async def add_topic(
    subject_id: int,
    payload: TopicCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> TopicOut:
    result = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    if result.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    topic = Topic(subject_id=subject_id, name=payload.name.strip(), mastery_score=payload.mastery_score)
    db.add(topic)
    await db.commit()
    await db.refresh(topic)
    return TopicOut.model_validate(topic)
