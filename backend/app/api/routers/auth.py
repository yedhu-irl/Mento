from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user
from app.api.schemas import LoginRequest, ProfileUpdateRequest, RegisterRequest, TokenResponse, UserOut
from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import get_db
from app.db.models import User

router = APIRouter(prefix="/auth", tags=["auth"])


def _mask_key(key: str | None) -> str | None:
    if not key or not key.strip():
        return None
    clean = key.strip()
    if len(clean) <= 8:
        return "••••" + clean[-2:]
    return clean[:4] + "••••" + clean[-4:]


def serialize_user(user: User) -> UserOut:
    masked = _mask_key(user.gemini_api_key)
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        education_level=user.education_level,
        studying_focus=user.studying_focus,
        daily_goal_problems=user.daily_goal_problems,
        daily_reminder_time=user.daily_reminder_time,
        tutor_mode=user.tutor_mode,
        has_api_key=bool(masked),
        api_key_masked=masked,
        practice_enabled=user.practice_enabled,
        practice_frequency=user.practice_frequency,
        practice_questions_count=user.practice_questions_count,
        practice_difficulty=user.practice_difficulty,
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    existing = await db.execute(select(User).where(User.email == payload.email.lower()))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    clean_key = payload.gemini_api_key.strip() if payload.gemini_api_key else None
    user = User(
        email=payload.email.lower(),
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        education_level=payload.education_level.strip(),
        studying_focus=payload.studying_focus.strip(),
        daily_goal_problems=payload.daily_goal_problems,
        gemini_api_key=clean_key or None,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(str(user.id))
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)) -> TokenResponse:
    result = await db.execute(select(User).where(User.email == payload.email.lower()))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    token = create_access_token(str(user.id))
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.get("/me", response_model=UserOut)
async def me(current_user: User = Depends(get_current_user)) -> UserOut:
    return serialize_user(current_user)


@router.patch("/profile", response_model=UserOut)
async def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserOut:
    updates = payload.model_dump(exclude_unset=True)
    clear_key = updates.pop("clear_api_key", False)
    if clear_key:
        current_user.gemini_api_key = None
    if "gemini_api_key" in updates:
        raw_key = updates.pop("gemini_api_key")
        if raw_key and str(raw_key).strip():
            current_user.gemini_api_key = str(raw_key).strip()
    if "email" in updates and updates["email"]:
        updates["email"] = updates["email"].lower()
    for field, value in updates.items():
        setattr(current_user, field, value)
    if current_user.practice_questions_count:
        current_user.daily_goal_problems = current_user.practice_questions_count
    await db.commit()
    await db.refresh(current_user)
    return serialize_user(current_user)
