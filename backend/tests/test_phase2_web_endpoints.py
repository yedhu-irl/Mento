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
async def test_phase2_web_curriculum_diagnostic_roadmap_and_activity():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "email": "webuser@mento.edu",
                "password": "securepassword123",
                "full_name": "Aarav",
                "education_level": "Grade 12 STEM",
                "studying_focus": "Calculus & Physics",
            },
        )
        assert reg.status_code == 201
        headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

        # 1. Practice defaults to disabled; API key & schedule update work cleanly
        assert reg.json()["user"]["practice_enabled"] is False
        assert reg.json()["user"]["has_api_key"] is False

        prof = await client.patch(
            "/api/v1/auth/profile",
            headers=headers,
            json={
                "studying_focus": "JEE Physics & Calculus",
                "gemini_api_key": "AIzaTestKey123456789",
                "practice_enabled": True,
                "practice_frequency": "monthly",
                "practice_questions_count": 4,
                "practice_difficulty": "adaptive",
            },
        )
        assert prof.status_code == 200
        assert prof.json()["studying_focus"] == "JEE Physics & Calculus"
        assert prof.json()["has_api_key"] is True
        assert prof.json()["api_key_masked"] == "AIza••••6789"
        assert prof.json()["practice_enabled"] is True
        assert prof.json()["practice_frequency"] == "monthly"

        # 2. Split entire curriculum
        split = await client.post(
            "/api/v1/curriculum/split",
            headers=headers,
            data={"raw_text": "Calculus: Chain Rule, Integrals\nPhysics: Kinematics"},
        )
        assert split.status_code == 200
        extracted = split.json()["subjects"]
        assert len(extracted) == 2

        # 3. Create subject with cadence & initial topics
        sub = await client.post(
            "/api/v1/subjects",
            headers=headers,
            json={
                "name": extracted[0]["name"],
                "level_note": extracted[0]["syllabus_summary"],
                "cadence_frequency": "weekly",
                "cadence_questions_count": 5,
                "initial_topics": extracted[0]["topics"],
            },
        )
        assert sub.status_code == 201
        sub_id = sub.json()["id"]
        assert sub.json()["cadence_frequency"] == "weekly"
        assert sub.json()["cadence_questions_count"] == 5

        # 4. Prerequisite + core diagnostic (6 MCQs) & submit updates heatmap + mastery
        diag = await client.post(f"/api/v1/subjects/{sub_id}/diagnostic", headers=headers)
        assert diag.status_code == 200
        assert len(diag.json()["questions"]) >= 6
        assert any(q["category"] == "prerequisite" for q in diag.json()["questions"])

        diag_sub = await client.post(
            f"/api/v1/subjects/{sub_id}/diagnostic/submit",
            headers=headers,
            json={"weak_topics": ["Chain Rule"], "strong_topics": ["Integrals"]},
        )
        assert diag_sub.status_code == 200
        assert diag_sub.json()["diagnostic_completed"] is True

        # 5. Generate detailed multi-phase roadmap -> Save Roadmap
        plan = await client.post(
            f"/api/v1/subjects/{sub_id}/plan",
            headers=headers,
            json={"weak_topics": ["Chain Rule"], "skipped_diagnostic": False},
        )
        assert plan.status_code == 200
        steps = plan.json()["steps"]
        assert len(steps) >= 2
        assert steps[0]["priority"] in {"foundation_gap", "weak_spot"}
        assert len(steps[0]["subtopics"]) >= 2

        saved_sub = await client.post(
            f"/api/v1/subjects/{sub_id}/roadmap",
            headers=headers,
            json={"weak_topics": ["Chain Rule"], "steps": steps},
        )
        assert saved_sub.status_code == 200
        milestones = saved_sub.json()["roadmap"]
        assert len(milestones) == len(steps)

        # 6. Subtopic toggle & Feynman milestone verify -> updates heatmap & mastery
        rm_id = milestones[0]["id"]
        subtopics = milestones[0]["subtopics"]
        subtopics[0]["done"] = True
        sub_toggle = await client.patch(
            f"/api/v1/roadmap/{rm_id}",
            headers=headers,
            json={"subtopics": subtopics},
        )
        assert sub_toggle.status_code == 200
        assert sub_toggle.json()["subtopics"][0]["done"] is True

        toggled = await client.patch(
            f"/api/v1/roadmap/{rm_id}",
            headers=headers,
            json={"feynman_verified": True},
        )
        assert toggled.status_code == 200
        assert toggled.json()["done"] is True
        assert toggled.json()["feynman_verified"] is True

        act_list = await client.get("/api/v1/graph/activity", headers=headers)
        assert act_list.status_code == 200
        assert len(act_list.json()) == 1

        heatmap = await client.get("/api/v1/graph/heatmap?days=112", headers=headers)
        assert heatmap.status_code == 200
        assert heatmap.json()["current_streak"] == 1
        assert heatmap.json()["active_days"] == 1
