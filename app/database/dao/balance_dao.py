from datetime import date
from typing import Optional, Sequence

from sqlalchemy import select

from app.database.dao.base import BaseDAO
from app.database.models import Balance


class BalanceDAO(BaseDAO[Balance]):
    model = Balance

    def get_by_account_and_date(
        self, account_id: int, entry_date: date
    ) -> Optional[Balance]:
        stmt = select(Balance).filter_by(account_id=account_id, date=entry_date)
        return self.db.scalars(stmt).first()

    def get_history(
        self,
        account_ids: list[int] | None = None,
        date_from: date | None = None,
        date_to: date | None = None,
    ) -> Sequence[Balance]:
        stmt = select(Balance)
        if account_ids:
            stmt = stmt.filter(Balance.account_id.in_(account_ids))
        if date_from:
            stmt = stmt.filter(Balance.date >= date_from)
        if date_to:
            stmt = stmt.filter(Balance.date <= date_to)
        stmt = stmt.order_by(Balance.date)
        return self.db.scalars(stmt).all()
