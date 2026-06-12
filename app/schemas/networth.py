from datetime import date

from pydantic import BaseModel


class NetWorthSummary(BaseModel):
    total: float
    change_absolute: float
    change_percent: float
    period: str


class HistoryPoint(BaseModel):
    date: date
    total: float
    by_category: dict[str, float]


class Breakdown(BaseModel):
    label: str
    amount: float
    percentage: float


class MonthlyChange(BaseModel):
    month: str
    change: float
    inflow: float
    outflow: float
