from functools import lru_cache

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    app_title: str = "Kapitalometr"
    app_version: str = "1.0.0"
    debug: bool = False
    database_url: str = "sqlite:///kapitalometr.db"
    base_currency: str = "RUB"
    currency_api_url: str = "https://api.exchangerate-api.com/v4/latest"
    currency_cache_ttl_hours: int = 24

    model_config = {"env_prefix": "KAP_", "env_file": ".env"}


@lru_cache()
def get_settings() -> Settings:
    return Settings()
