from typing import Optional, Sequence

from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.database.dao.base import BaseDAO
from app.database.models import Account


class AccountDAO(BaseDAO[Account]):
    model = Account

    def get_all_with_latest_balance(
        self, active_only: bool = True
    ) -> Sequence[Account]:
        stmt = select(Account).options(joinedload(Account.balances))
        if active_only:
            stmt = stmt.filter_by(is_active=True)
        stmt = stmt.order_by(Account.name)
        return self.db.scalars(stmt).unique().all()

    def get_by_id_with_balances(self, account_id: int) -> Optional[Account]:
        stmt = (
            select(Account)
            .options(joinedload(Account.balances))
            .filter_by(id=account_id)
        )
        return self.db.scalars(stmt).unique().first()
