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


@pytest.mark.asyncio
async def test_phase1_end_to_end_study_and_heatmap_flow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Health check
        health = await client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # 2. Register student
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "student@mento.edu",
                "password": "securepassword123",
                "full_name": "Aarav",
                "education_level": "Grade 11 STEM",
                "daily_goal_problems": 3,
            },
        )
        assert reg.status_code == 201
        token = reg.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 3. Create two subjects (Math with daily reminder, Physics without)
        math_sub = await client.post(
            "/api/v1/subjects",
            headers=headers,
            json={
                "name": "Calculus",
                "level_note": "Derivatives & Algebra",
                "reminder_enabled": True,
                "reminder_hour": 19,
                "reminder_minute": 30,
                "graph_enabled": True,
            },
        )
        assert math_sub.status_code == 201
        math_id = math_sub.json()["id"]

        phys_sub = await client.post(
            "/api/v1/subjects",
            headers=headers,
            json={"name": "Physics", "level_note": "Kinematics", "graph_enabled": True},
        )
        assert phys_sub.status_code == 201
        phys_id = phys_sub.json()["id"]

        # 4. Daily problem
        prob = await client.get(f"/api/v1/study/daily-problem?subject_id={math_id}", headers=headers)
        assert prob.status_code == 200
        prob_prompt = prob.json()["problem_prompt"]

        # 5. OCR extraction (handwriting image -> editable LaTeX)
        ocr = await client.post(
            "/api/v1/study/ocr",
            headers=headers,
            files={"image": ("work.jpg", b"fake-jpeg-bytes", "image/jpeg")},
        )
        assert ocr.status_code == 200
        raw_latex = ocr.json()["latex"]
        assert len(raw_latex) > 0

        # 6. Student verifies & edits LaTeX (wrong step first -> Socratic hint)
        wrong_grade = await client.post(
            "/api/v1/study/grade",
            headers=headers,
            json={
                "subject_id": math_id,
                "problem_prompt": prob_prompt,
                "ocr_raw_latex": raw_latex,
                "verified_latex": r"3x - 2 = 19 \implies x = 6",
            },
        )
        assert wrong_grade.status_code == 200
        wrong_data = wrong_grade.json()
        assert wrong_data["is_correct"] is False
        assert len(wrong_data["socratic_hint"]) > 0
        assert len(wrong_data["feynman_prompt"]) > 0

        # 7. Student retries with corrected solution
        right_grade = await client.post(
            "/api/v1/study/grade",
            headers=headers,
            json={
                "subject_id": math_id,
                "problem_prompt": prob_prompt,
                "ocr_raw_latex": raw_latex,
                "verified_latex": r"3x - 2 = 19 \implies 3x = 21 \implies x = 7",
            },
        )
        assert right_grade.status_code == 200
        assert right_grade.json()["is_correct"] is True

        # 8. Check Overall vs Per-Subject GitHub heatmap
        overall_graph = await client.get("/api/v1/graph/heatmap?days=14", headers=headers)
        assert overall_graph.status_code == 200
        assert overall_graph.json()["current_streak"] == 1
        assert overall_graph.json()["total_problems_solved"] == 1

        math_graph = await client.get(f"/api/v1/graph/heatmap?subject_id={math_id}&days=14", headers=headers)
        assert math_graph.status_code == 200
        assert math_graph.json()["total_problems_solved"] == 1

        phys_graph = await client.get(f"/api/v1/graph/heatmap?subject_id={phys_id}&days=14", headers=headers)
        assert phys_graph.status_code == 200
        assert phys_graph.json()["total_problems_solved"] == 0
        assert phys_graph.json()["current_streak"] == 0
