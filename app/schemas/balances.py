from datetime import date
from typing import Optional

from pydantic import BaseModel


class BalanceCreate(BaseModel):
    account_id: int
    date: date
    amount: float


class BalanceUpdate(BaseModel):
    date: Optional[date] = None
    amount: Optional[float] = None


class BalanceOut(BaseModel):
    id: int
    account_id: int
    date: date
    amount: float

    model_config = {"from_attributes": True}
