import json
import math
from datetime import date, timezone
import datetime as dt
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import ConceptMastery, MaterialChunk, MistakeEntry, StudyMaterial
from app.llm.base import LLMClient


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if na == 0.0 or nb == 0.0:
        return 0.0
    return dot / (na * nb)


async def retrieve_hybrid_context(
    db: AsyncSession,
    llm: LLMClient,
    user_id: int,
    subject_id: int,
    query_text: str,
    top_k: int = 3,
) -> tuple[list[str], list[str]]:
    """
    Returns (formatted_rag_chunks_with_citations, due_srs_concepts)
    combining uploaded study materials and student mastery/SRS memory.
    """
    # 1. Material vector retrieval
    stmt = (
        select(MaterialChunk, StudyMaterial.filename)
        .join(StudyMaterial, MaterialChunk.material_id == StudyMaterial.id)
        .where(MaterialChunk.user_id == user_id, MaterialChunk.subject_id == subject_id)
    )
    rows = (await db.execute(stmt)).all()
    formatted_chunks: list[str] = []
    if rows:
        query_emb = (await llm.embed_texts([query_text]))[0]
        scored: list[tuple[float, str]] = []
        for chunk, filename in rows:
            emb = json.loads(chunk.embedding_json)
            score = _cosine_similarity(query_emb, emb)
            scored.append((score, f"[{filename}, p.{chunk.page_number}] {chunk.content}"))
        scored.sort(key=lambda item: item[0], reverse=True)
        formatted_chunks = [text for _, text in scored[:top_k]]

    # 2. Due Spaced Repetition (SRS) weak concepts
    today: date = dt.datetime.now(timezone.utc).date()
    srs_stmt = (
        select(MistakeEntry.concept_tag)
        .where(
            MistakeEntry.user_id == user_id,
            MistakeEntry.subject_id == subject_id,
            MistakeEntry.resolved.is_(False),
            MistakeEntry.next_review_date <= today,
        )
        .order_by(MistakeEntry.next_review_date.asc())
        .limit(3)
    )
    due_concepts = [row[0] for row in (await db.execute(srs_stmt)).all() if row[0]]

    # 3. Append Student Mastery summary context if available
    mastery_stmt = (
        select(ConceptMastery)
        .where(ConceptMastery.user_id == user_id, ConceptMastery.subject_id == subject_id)
        .order_by(ConceptMastery.confidence_score.asc())
        .limit(3)
    )
    masteries = (await db.execute(mastery_stmt)).scalars().all()
    if masteries:
        summary = "; ".join(
            f"{m.concept_tag}: conf={m.confidence_score:.1f}, feynman={'ok' if m.feynman_verified else 'pending'}"
            for m in masteries
        )
        formatted_chunks.append(f"[Student Mastery Memory] {summary}")

    return formatted_chunks, due_concepts
