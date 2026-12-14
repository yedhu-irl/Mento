import json
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import StudyMaterialOut
from app.db.database import get_db
from app.db.models import MaterialChunk, StudyMaterial, Subject, User
from app.llm.factory import get_embedding_client
from app.rag.ingest import chunk_pages, extract_pages_from_bytes

router = APIRouter(prefix="/subjects/{subject_id}/materials", tags=["materials"])


@router.get("", response_model=list[StudyMaterialOut])
async def list_materials(
    subject_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[StudyMaterialOut]:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    if sub_res.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    res = await db.execute(
        select(StudyMaterial)
        .where(StudyMaterial.user_id == current_user.id, StudyMaterial.subject_id == subject_id)
        .order_by(StudyMaterial.id.desc())
    )
    return [StudyMaterialOut.model_validate(m) for m in res.scalars().all()]


@router.post("", response_model=StudyMaterialOut, status_code=status.HTTP_201_CREATED)
async def upload_material(
    subject_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> StudyMaterialOut:
    sub_res = await db.execute(
        select(Subject).where(Subject.id == subject_id, Subject.user_id == current_user.id)
    )
    if sub_res.scalar_one_or_none() is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Subject not found")

    raw_bytes = await file.read()
    filename = file.filename or "notes.txt"
    pages = extract_pages_from_bytes(filename, raw_bytes)
    chunks = chunk_pages(pages)
    if not chunks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No readable text found in uploaded file",
        )

    llm = get_embedding_client(current_user)
    embeddings = await llm.embed_texts([text for _, text in chunks])

    material = StudyMaterial(
        user_id=current_user.id,
        subject_id=subject_id,
        filename=filename,
        chunk_count=len(chunks),
    )
    db.add(material)
    await db.flush()

    for (page_num, content), emb in zip(chunks, embeddings):
        db.add(
            MaterialChunk(
                material_id=material.id,
                user_id=current_user.id,
                subject_id=subject_id,
                page_number=page_num,
                content=content,
                embedding_json=json.dumps(emb),
            )
        )

    await db.commit()
    await db.refresh(material)
    return StudyMaterialOut.model_validate(material)
