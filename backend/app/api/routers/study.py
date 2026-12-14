import json
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import GradeRequest, GradeResponse
from app.db.database import get_db
from app.db.models import StudyAttempt, Subject, Topic, User
from app.llm.base import DailyProblemResult, OcrExtractResult
from app.llm.factory import get_llm_client
from app.rag.retriever import retrieve_hybrid_context
from app.services.activity import add_daily_effort, adjust_topic_mastery
from app.services.srs import record_attempt_learning_state

router = APIRouter(prefix="/study", tags=["study"])


@router.get("/daily-problem", response_model=DailyProblemResult)
async def get_daily_problem(
    subject_id: int,
    difficulty: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DailyProblemResult:
    subject_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    subject = subject_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    recent_res = await db.execute(
        select(StudyAttempt.pinpointed_step)
        .where(
            StudyAttempt.user_id == current_user.id,
            StudyAttempt.subject_id == subject.id,
            StudyAttempt.is_correct.is_(False),
        )
        .order_by(StudyAttempt.id.desc())
        .limit(5)
    )
    recent_mistakes = [row[0] for row in recent_res.all() if row[0]]

    topics_res = await db.execute(
        select(Topic).where(Topic.subject_id == subject.id).order_by(Topic.mastery_score.asc())
    )
    topics = topics_res.scalars().all()
    topic_summary = ", ".join(f"{t.name} ({t.mastery_score}%)" for t in topics[:6])
    try:
        diag_weak = json.loads(subject.diagnostic_weak_topics_json or "[]")
    except Exception:
        diag_weak = []
    lowest_topics = [t.name for t in topics if t.mastery_score < 60]
    weak_topics = list(dict.fromkeys([*diag_weak, *lowest_topics]))

    llm = get_llm_client(current_user)
    rag_chunks, due_srs_concepts = await retrieve_hybrid_context(
        db=db,
        llm=llm,
        user_id=current_user.id,
        subject_id=subject.id,
        query_text=f"{subject.name} {subject.level_note} {' '.join(weak_topics)} {' '.join(recent_mistakes)}",
    )

    eff_difficulty = difficulty or subject.practice_difficulty or current_user.practice_difficulty or "adaptive"
    return await llm.generate_daily_problem(
        subject_name=subject.name,
        education_level=current_user.education_level,
        level_note=subject.level_note,
        recent_mistakes=recent_mistakes,
        due_srs_concepts=due_srs_concepts,
        rag_chunks=rag_chunks,
        difficulty_mode=eff_difficulty,
        weak_topics=weak_topics,
        topic_mastery_summary=topic_summary,
    )


@router.post("/ocr", response_model=OcrExtractResult)
async def extract_handwriting_ocr(
    image: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
) -> OcrExtractResult:
    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image is empty")

    mime_type = image.content_type or "image/jpeg"
    llm = get_llm_client(current_user)
    return await llm.extract_handwriting(image_bytes=image_bytes, mime_type=mime_type)


@router.post("/grade", response_model=GradeResponse)
async def grade_verified_solution(
    payload: GradeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> GradeResponse:
    subject_res = await db.execute(
        select(Subject).where(Subject.id == payload.subject_id, Subject.user_id == current_user.id)
    )
    subject = subject_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    llm = get_llm_client(current_user)
    rag_chunks, _ = await retrieve_hybrid_context(
        db=db,
        llm=llm,
        user_id=current_user.id,
        subject_id=subject.id,
        query_text=f"{payload.concept_tag} {payload.problem_prompt} {payload.verified_latex}",
    )

    feedback = await llm.grade_verified_solution(
        subject_name=subject.name,
        problem_prompt=payload.problem_prompt,
        verified_latex=payload.verified_latex,
        education_level=current_user.education_level,
        tutor_mode=current_user.tutor_mode,
        rag_chunks=rag_chunks,
    )

    attempt = StudyAttempt(
        user_id=current_user.id,
        subject_id=subject.id,
        concept_tag=payload.concept_tag,
        problem_prompt=payload.problem_prompt,
        ocr_raw_latex=payload.ocr_raw_latex,
        verified_latex=payload.verified_latex,
        is_correct=feedback.is_correct,
        mistake_type=feedback.mistake_type,
        pinpointed_step=feedback.pinpointed_step,
        socratic_hint=feedback.socratic_hint,
        full_solution_latex=feedback.full_solution_latex,
    )
    db.add(attempt)
    await db.flush()

    await record_attempt_learning_state(
        db=db,
        user_id=current_user.id,
        subject_id=subject.id,
        attempt_id=attempt.id,
        concept_tag=payload.concept_tag,
        is_correct=feedback.is_correct,
        mistake_type=feedback.mistake_type,
        summary=feedback.pinpointed_step,
    )

    await adjust_topic_mastery(
        db=db,
        subject_id=subject.id,
        topic_name=payload.concept_tag,
        delta=10 if feedback.is_correct else -5,
    )
    await add_daily_effort(
        db=db,
        user_id=current_user.id,
        subject_id=subject.id,
        effort_delta=feedback.effort_points,
        problems_delta=1 if feedback.is_correct else 0,
    )

    await db.commit()
    await db.refresh(attempt)

    return GradeResponse(
        attempt_id=attempt.id,
        is_correct=feedback.is_correct,
        mistake_type=feedback.mistake_type,
        pinpointed_step=feedback.pinpointed_step,
        socratic_hint=feedback.socratic_hint,
        feynman_prompt=feedback.feynman_prompt,
        full_solution_latex=feedback.full_solution_latex,
        effort_points=feedback.effort_points,
        citations=feedback.citations,
    )
