from datetime import date

from pydantic import BaseModel


class BalanceCreate(BaseModel):
    account_id: int
    date: date
    amount: float


class BalanceOut(BaseModel):
    id: int
    account_id: int
    date: date
    amount: float

    model_config = {"from_attributes": True}
