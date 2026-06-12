from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.sessions import get_db
from app.schemas.networth import (
    Breakdown,
    HistoryPoint,
    MonthlyChange,
    NetWorthSummary,
)
from app.services import networth as networth_service

router = APIRouter(prefix="/api/networth", tags=["networth"])


@router.get("/summary", response_model=NetWorthSummary)
def get_summary(
    period: str = Query("1m", pattern="^(1m|3m|6m|1y|all)$"),
    db: Session = Depends(get_db),
):
    return networth_service.get_summary(db, period=period)


@router.get("/history", response_model=list[HistoryPoint])
def get_history(
    months: int = Query(12, ge=1, le=120),
    categories: str | None = Query(None, description="comma-separated"),
    include_archived: bool = False,
    db: Session = Depends(get_db),
):
    cats = categories.split(",") if categories else None
    return networth_service.get_history(
        db,
        months=months,
        categories=cats,
        include_archived=include_archived,
    )


@router.get("/breakdown", response_model=list[Breakdown])
def get_breakdown(
    by: str = Query("category", pattern="^(category|currency)$"),
    include_archived: bool = False,
    db: Session = Depends(get_db),
):
    return networth_service.get_breakdown(
        db,
        by=by,
        include_archived=include_archived,
    )


@router.get("/monthly-change", response_model=list[MonthlyChange])
def get_monthly_change(
    months: int = Query(12, ge=1, le=60),
    db: Session = Depends(get_db),
):
    return networth_service.get_monthly_change(
        db,
        months=months,
    )
