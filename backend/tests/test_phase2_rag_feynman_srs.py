import pymupdf
import pytest
from httpx import ASGITransport, AsyncClient

from app.db.database import Base, engine
from app.main import app


@pytest.fixture(autouse=True)
async def reset_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield


def _make_sample_pdf(text: str) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


@pytest.mark.asyncio
async def test_phase2_rag_pdf_feynman_and_srs_journal():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "phase2@mento.edu",
                "password": "securepassword123",
                "full_name": "Diya",
                "education_level": "College Calculus",
            },
        )
        assert reg.status_code == 201
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

        sub = await client.post(
            "/api/v1/subjects",
            headers=headers,
            json={"name": "Algebra", "level_note": "Distributive property & linear equations"},
        )
        assert sub.status_code == 201
        subject_id = sub.json()["id"]

        # 1. Upload real PDF notes into subject RAG
        pdf_bytes = _make_sample_pdf(
            "Chapter 1: Distributive Property. Multiplying a factor outside parentheses scales every term inside."
        )
        upload = await client.post(
            f"/api/v1/subjects/{subject_id}/materials",
            headers=headers,
            files={"file": ("algebra_ch1.pdf", pdf_bytes, "application/pdf")},
        )
        assert upload.status_code == 201
        assert upload.json()["chunk_count"] >= 1

        # 2. Daily problem retrieves citation from uploaded PDF
        prob = await client.get(f"/api/v1/study/daily-problem?subject_id={subject_id}", headers=headers)
        assert prob.status_code == 200
        assert any("algebra_ch1.pdf" in c for c in prob.json()["citations"])

        # 3. Wrong graded submission logs MistakeEntry into SRS journal
        wrong = await client.post(
            "/api/v1/study/grade",
            headers=headers,
            json={
                "subject_id": subject_id,
                "concept_tag": "Distributive Property",
                "problem_prompt": prob.json()["problem_prompt"],
                "ocr_raw_latex": "3x - 2 = 19",
                "verified_latex": "3x - 2 = 19 => x = 6",
            },
        )
        assert wrong.status_code == 200
        assert wrong.json()["is_correct"] is False

        mistakes = await client.get(f"/api/v1/journal/mistakes?subject_id={subject_id}", headers=headers)
        assert mistakes.status_code == 200
        assert len(mistakes.json()) == 1
        mistake_id = mistakes.json()[0]["id"]
        assert mistakes.json()[0]["srs_stage"] == 0

        # 4. Advance SRS stages 0 -> 1 -> 2 -> 3 (resolved)
        r1 = await client.post(
            f"/api/v1/journal/mistakes/{mistake_id}/review",
            headers=headers,
            json={"recalled_successfully": True},
        )
        assert r1.status_code == 200
        assert r1.json()["srs_stage"] == 1

        r2 = await client.post(
            f"/api/v1/journal/mistakes/{mistake_id}/review",
            headers=headers,
            json={"recalled_successfully": True},
        )
        assert r2.json()["srs_stage"] == 2

        r3 = await client.post(
            f"/api/v1/journal/mistakes/{mistake_id}/review",
            headers=headers,
            json={"recalled_successfully": True},
        )
        assert r3.json()["resolved"] is True

        # 5. Feynman Technique: reject vague explanation, then pass clear intuition
        vague = await client.post(
            "/api/v1/feynman/evaluate",
            headers=headers,
            json={
                "subject_id": subject_id,
                "concept_tag": "Distributive Property",
                "feynman_prompt": wrong.json()["feynman_prompt"],
                "student_explanation": "you just multiply it",
            },
        )
        assert vague.status_code == 200
        assert vague.json()["passed"] is False
        assert len(vague.json()["detected_gaps"]) > 0

        clear = await client.post(
            "/api/v1/feynman/evaluate",
            headers=headers,
            json={
                "subject_id": subject_id,
                "concept_tag": "Distributive Property",
                "feynman_prompt": wrong.json()["feynman_prompt"],
                "student_explanation": (
                    "Because parentheses mean a grouped bundle, multiplying by 3 means we have 3 copies "
                    "of every item inside the group, so both x and -2 get multiplied."
                ),
            },
        )
        assert clear.status_code == 200
        assert clear.json()["passed"] is True
        assert clear.json()["clarity_score"] >= 4
