from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Mento API"
    database_url: str = "sqlite+aiosqlite:///./mento.db"
    jwt_secret: str = "dev-insecure-secret-change-in-prod"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7  # 7 days

    llm_provider: str = "gemini"
    gemini_api_key: str = ""
    gemini_vision_model: str = "gemini-3.5-flash-lite"
    gemini_tutor_model: str = "gemini-3.5-flash-lite"
    gemini_embed_model: str = "gemini-embedding-001"


settings = Settings()
