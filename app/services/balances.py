from sqlalchemy.orm import Session

from app.database.dao import BalanceDAO
from app.database.models import Balance
from app.schemas.balances import BalanceCreate, BalanceOut


def upsert_balance(db: Session, data: BalanceCreate) -> BalanceOut:
    dao = BalanceDAO(db)
    existing = dao.get_by_account_and_date(data.account_id, data.date)
    if existing:
        updated = dao.update(existing, amount=data.amount)
        return BalanceOut.model_validate(updated)
    new_balance = Balance(**data.model_dump())
    created = dao.create(new_balance)
    return BalanceOut.model_validate(created)
