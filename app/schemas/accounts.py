from pydantic import BaseModel, Field


class AccountCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: str = "other"
    currency: str = "RUB"
    note: str = ""


class AccountUpdate(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=100)
    category: str | None = None
    currency: str | None = None
    is_active: bool | None = None
    note: str | None = None


class AccountOut(BaseModel):
    id: int
    name: str
    category: str
    currency: str
    is_active: bool
    note: str
    balance: float | None = None  # последний баланс в валюте счёта

    model_config = {"from_attributes": True}
