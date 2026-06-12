from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.sessions import get_db
from app.schemas.balances import BalanceCreate, BalanceOut
from app.services import balances as balance_service

router = APIRouter(prefix="/api/balances", tags=["balances"])


@router.post("", response_model=BalanceOut, status_code=201)
def add_balance(data: BalanceCreate, db: Session = Depends(get_db)):
    return balance_service.upsert_balance(db, data)
