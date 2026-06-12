from sqlalchemy.orm import Session

from app.database.dao import BalanceDAO
from app.database.models import Balance
from app.schemas.balances import BalanceCreate, BalanceOut, BalanceUpdate


def upsert_balance(db: Session, data: BalanceCreate) -> BalanceOut:
    dao = BalanceDAO(db)
    existing = dao.get_by_account_and_date(data.account_id, data.date)
    if existing:
        updated = dao.update(existing, amount=data.amount)
        return BalanceOut.model_validate(updated)
    new_balance = Balance(**data.model_dump())
    created = dao.create(new_balance)
    return BalanceOut.model_validate(created)


def update_balance(db: Session, balance_id: int, data: BalanceUpdate) -> BalanceOut:
    dao = BalanceDAO(db)
    balance = dao.get_by_id(balance_id)
    if not balance:
        raise ValueError(f"Balance {balance_id} not found")
    updated = dao.update(balance, **data.model_dump(exclude_unset=True))
    return BalanceOut.model_validate(updated)


def delete_balance(db: Session, balance_id: int) -> None:
    dao = BalanceDAO(db)
    balance = dao.get_by_id(balance_id)
    if not balance:
        raise ValueError(f"Balance {balance_id} not found")
    dao.delete(balance)


def list_balances(db: Session, account_id: int) -> list[BalanceOut]:
    dao = BalanceDAO(db)
    balances = dao.get_history(account_ids=[account_id])
    return [BalanceOut.model_validate(b) for b in balances]
