from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database.sessions import get_db
from app.schemas.balances import BalanceCreate, BalanceOut, BalanceUpdate
from app.services import balances as balance_service

router = APIRouter(prefix="/api/balances", tags=["balances"])


@router.get("/account/{account_id}", response_model=list[BalanceOut])
def list_balances(account_id: int, db: Session = Depends(get_db)):
    return balance_service.list_balances(db, account_id)


@router.post("", response_model=BalanceOut, status_code=201)
def add_balance(data: BalanceCreate, db: Session = Depends(get_db)):
    return balance_service.upsert_balance(db, data)


@router.put("/{balance_id}", response_model=BalanceOut)
def update_balance(balance_id: int, data: BalanceUpdate, db: Session = Depends(get_db)):
    try:
        return balance_service.update_balance(db, balance_id, data)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))


@router.delete("/{balance_id}", status_code=204)
def delete_balance(balance_id: int, db: Session = Depends(get_db)):
    try:
        balance_service.delete_balance(db, balance_id)
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
