from pydantic import BaseModel


class RatesOut(BaseModel):
    base: str
    rates: dict[str, float]
    updated_at: str  # ISO timestamp
