import json
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.routers.subjects import serialize_subject
from app.api.schemas import (
    DiagnosticSubmitRequest,
    PlanRequest,
    RoadmapMilestoneOut,
    RoadmapResourceOut,
    RoadmapSubtopicOut,
    SaveRoadmapRequest,
    SubjectOut,
    UpdateMilestoneRequest,
)
from app.db.database import get_db
from app.db.models import RoadmapMilestone, Subject, Topic, User
from app.llm.base import CurriculumSplitResult, DiagnosticMcqListResult, StudyPlanGenResult
from app.llm.factory import get_llm_client
from app.rag.ingest import extract_pages_from_bytes
from app.rag.retriever import retrieve_hybrid_context
from app.services.activity import add_daily_effort, adjust_topic_mastery

router = APIRouter(tags=["curriculum-roadmap"])

PALETTE = ["#2563EB", "#0D9488", "#7C3AED", "#EA580C", "#16A34A", "#E11D48", "#0284C7", "#CA8A04"]


@router.post("/curriculum/split", response_model=CurriculumSplitResult)
async def split_curriculum(
    raw_text: str = Form(default=""),
    file: UploadFile | None = File(default=None),
    current_user: User = Depends(get_current_user),
) -> CurriculumSplitResult:
    extracted = raw_text.strip()
    if file is not None:
        raw_bytes = await file.read()
        pages = extract_pages_from_bytes(file.filename or "syllabus.pdf", raw_bytes)
        pdf_text = "\n".join(text for _, text in pages)
        extracted = f"{extracted}\n{pdf_text}".strip()

    if not extracted:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide curriculum text or upload a readable syllabus file.",
        )

    llm = get_llm_client(current_user)
    return await llm.split_curriculum(extracted, current_user.education_level)


@router.post("/subjects/{subject_id}/diagnostic", response_model=DiagnosticMcqListResult)
async def generate_subject_diagnostic(
    subject_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DiagnosticMcqListResult:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = sub_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    topics_res = await db.execute(select(Topic.name).where(Topic.subject_id == subject.id))
    topics = [r[0] for r in topics_res.all()]

    llm = get_llm_client(current_user)
    rag_chunks, _ = await retrieve_hybrid_context(
        db=db,
        llm=llm,
        user_id=current_user.id,
        subject_id=subject.id,
        query_text=f"{subject.name} {subject.level_note} {' '.join(topics)}",
    )
    return await llm.generate_diagnostic_mcqs(
        subject_name=subject.name,
        syllabus_summary=subject.level_note,
        topics=topics,
        rag_chunks=rag_chunks,
    )


@router.post("/subjects/{subject_id}/diagnostic/submit", response_model=SubjectOut)
async def submit_subject_diagnostic(
    subject_id: int,
    payload: DiagnosticSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubjectOut:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = sub_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    subject.diagnostic_completed = True
    subject.diagnostic_weak_topics_json = json.dumps(payload.weak_topics)
    for t in payload.weak_topics:
        await adjust_topic_mastery(db, subject.id, t, -10)
    for t in payload.strong_topics:
        await adjust_topic_mastery(db, subject.id, t, +15)
    await add_daily_effort(db, current_user.id, subject.id, effort_delta=2, problems_delta=0)
    await db.commit()
    await db.refresh(subject)
    return await serialize_subject(db, subject)


@router.post("/subjects/{subject_id}/plan", response_model=StudyPlanGenResult)
async def generate_subject_plan(
    subject_id: int,
    payload: PlanRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StudyPlanGenResult:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = sub_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    topics_res = await db.execute(select(Topic.name).where(Topic.subject_id == subject.id))
    topics = [r[0] for r in topics_res.all()]

    llm = get_llm_client(current_user)
    rag_chunks, _ = await retrieve_hybrid_context(
        db=db,
        llm=llm,
        user_id=current_user.id,
        subject_id=subject.id,
        query_text=f"{subject.name} {subject.level_note} {' '.join(payload.weak_topics)}",
    )
    return await llm.generate_study_plan_and_roadmap(
        subject_name=subject.name,
        syllabus_summary=subject.level_note,
        weak_topics=payload.weak_topics,
        topics=topics,
        rag_chunks=rag_chunks,
    )


@router.post("/subjects/{subject_id}/roadmap", response_model=SubjectOut)
async def save_subject_roadmap(
    subject_id: int,
    payload: SaveRoadmapRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> SubjectOut:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = sub_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    subject.diagnostic_completed = True
    subject.diagnostic_weak_topics_json = json.dumps(payload.weak_topics)

    await db.execute(delete(RoadmapMilestone).where(RoadmapMilestone.subject_id == subject.id))
    for step in payload.steps:
        db.add(
            RoadmapMilestone(
                user_id=current_user.id,
                subject_id=subject.id,
                phase_label=step.phase_label.strip() or "Phase 1",
                title=step.title.strip(),
                topic=step.topic.strip(),
                target_window=step.target_window.strip(),
                priority=step.priority,
                why_needed=step.why_needed.strip(),
                subtopics_json=json.dumps([st.model_dump() for st in step.subtopics]),
                resources_json=json.dumps([r.model_dump() for r in step.resources]),
                done=False,
                feynman_verified=False,
            )
        )

    await db.commit()
    await db.refresh(subject)
    return await serialize_subject(db, subject)


@router.patch("/roadmap/{milestone_id}", response_model=RoadmapMilestoneOut)
async def update_roadmap_milestone(
    milestone_id: int,
    payload: UpdateMilestoneRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> RoadmapMilestoneOut:
    res = await db.execute(
        select(RoadmapMilestone).where(
            RoadmapMilestone.id == milestone_id,
            RoadmapMilestone.user_id == current_user.id,
        )
    )
    milestone = res.scalar_one_or_none()
    if milestone is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Milestone not found")

    effort_earned = 0
    mastery_delta = 0

    if payload.subtopics is not None:
        try:
            old_done = sum(1 for st in json.loads(milestone.subtopics_json or "[]") if st.get("done"))
        except Exception:
            old_done = 0
        new_done = sum(1 for st in payload.subtopics if st.done)
        if new_done > old_done:
            effort_earned += new_done - old_done
            mastery_delta += 4 * (new_done - old_done)
        milestone.subtopics_json = json.dumps([st.model_dump() for st in payload.subtopics])
        if payload.subtopics and all(st.done for st in payload.subtopics) and not milestone.done:
            milestone.done = True
            effort_earned += 2
            mastery_delta += 8

    if payload.done is not None and payload.done != milestone.done:
        if payload.done:
            effort_earned += 2
            mastery_delta += 8
        milestone.done = payload.done

    if payload.feynman_verified is not None:
        if payload.feynman_verified and not milestone.feynman_verified:
            effort_earned += 3
            mastery_delta += 12
        milestone.feynman_verified = payload.feynman_verified
        if payload.feynman_verified:
            milestone.done = True

    if effort_earned > 0:
        await add_daily_effort(
            db,
            current_user.id,
            milestone.subject_id,
            effort_delta=effort_earned,
            problems_delta=0,
        )
    if mastery_delta > 0:
        await adjust_topic_mastery(db, milestone.subject_id, milestone.topic, mastery_delta)

    await db.commit()
    await db.refresh(milestone)
    resources = [RoadmapResourceOut(**r) for r in json.loads(milestone.resources_json or "[]")]
    subtopics = [RoadmapSubtopicOut(**st) for st in json.loads(milestone.subtopics_json or "[]")]
    return RoadmapMilestoneOut(
        id=milestone.id,
        subject_id=milestone.subject_id,
        phase_label=milestone.phase_label or "Phase 1",
        title=milestone.title,
        topic=milestone.topic,
        target_window=milestone.target_window,
        priority=milestone.priority,
        why_needed=milestone.why_needed or "",
        subtopics=subtopics,
        resources=resources,
        done=milestone.done,
        feynman_verified=milestone.feynman_verified,
    )
