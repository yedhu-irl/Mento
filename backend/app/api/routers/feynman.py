from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import FeynmanEvalRequest, FeynmanEvalResponse
from app.db.database import get_db
from app.db.models import ConceptMastery, Subject, User
from app.llm.factory import get_llm_client
from app.rag.retriever import retrieve_hybrid_context
from app.services.activity import add_daily_effort, adjust_topic_mastery

router = APIRouter(prefix="/feynman", tags=["feynman"])


@router.post("/evaluate", response_model=FeynmanEvalResponse)
async def evaluate_feynman_teachback(
    payload: FeynmanEvalRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FeynmanEvalResponse:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == payload.subject_id, Subject.user_id == current_user.id)
    )
    subject = sub_res.scalar_one_or_none()
    if subject is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    llm = get_llm_client(current_user)
    rag_chunks, _ = await retrieve_hybrid_context(
        db=db,
        llm=llm,
        user_id=current_user.id,
        subject_id=subject.id,
        query_text=f"{payload.concept_tag} {payload.feynman_prompt} {payload.student_explanation}",
    )

    result = await llm.evaluate_feynman(
        subject_name=subject.name,
        concept_tag=payload.concept_tag,
        feynman_prompt=payload.feynman_prompt,
        student_explanation=payload.student_explanation,
        education_level=current_user.education_level,
        rag_chunks=rag_chunks,
    )

    mastery_res = await db.execute(
        select(ConceptMastery).where(
            ConceptMastery.user_id == current_user.id,
            ConceptMastery.subject_id == subject.id,
            ConceptMastery.concept_tag == payload.concept_tag,
        )
    )
    mastery = mastery_res.scalar_one_or_none()
    if mastery is None:
        mastery = ConceptMastery(
            user_id=current_user.id,
            subject_id=subject.id,
            concept_tag=payload.concept_tag,
            confidence_score=0.9 if result.passed else 0.4,
            feynman_verified=result.passed,
            last_summary=result.refined_takeaway,
        )
        db.add(mastery)
    else:
        if result.passed:
            mastery.feynman_verified = True
            mastery.confidence_score = min(1.0, max(mastery.confidence_score, 0.85))
        mastery.last_summary = result.refined_takeaway

    if result.passed:
        await add_daily_effort(db, current_user.id, subject.id, effort_delta=4, problems_delta=0)
        await adjust_topic_mastery(db, subject.id, payload.concept_tag, delta=15)
    else:
        await add_daily_effort(db, current_user.id, subject.id, effort_delta=1, problems_delta=0)

    await db.commit()
    return FeynmanEvalResponse(**result.model_dump())
