import os
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    llm_provider: str = os.getenv("LLM_PROVIDER", "openai")
    openai_api_key: str = os.getenv("OPENAI_API_KEY", "")
    openai_model: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")

    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./data/resumeforge.db")
    storage_dir: str = os.getenv("STORAGE_DIR", "./data/storage")
    latex_compiler: str = os.getenv("LATEX_COMPILER", "auto")
    latex_timeout_seconds: int = int(os.getenv("LATEX_TIMEOUT_SECONDS", "30"))
    max_upload_size_mb: int = int(os.getenv("MAX_UPLOAD_SIZE_MB", "10"))
    cors_origins: str = os.getenv(
        "CORS_ORIGINS",
        "https://padmapiyush.in,https://www.padmapiyush.in,http://localhost:3000,http://127.0.0.1:3000",
    )

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def storage_path(self) -> Path:
        p = Path(self.storage_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def db_file_path(self) -> Path:
        url = self.database_url
        if url.startswith("sqlite:///"):
            rel = url.replace("sqlite:///", "", 1)
            p = Path(rel)
            p.parent.mkdir(parents=True, exist_ok=True)
            return p
        p = Path("./data/resumeforge.db")
        p.parent.mkdir(parents=True, exist_ok=True)
        return p

    def has_active_llm_key(self) -> bool:
        if self.llm_provider == "openai":
            return bool(self.openai_api_key and "your_" not in self.openai_api_key)
        if self.llm_provider == "gemini":
            return bool(self.gemini_api_key and "your_" not in self.gemini_api_key)
        return False


settings = Settings()
