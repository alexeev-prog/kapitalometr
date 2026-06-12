from typing import Sequence

from sqlalchemy.orm import Session

from app.database.dao import AccountDAO
from app.database.models import Account
from app.schemas.accounts import AccountCreate, AccountOut, AccountUpdate


def list_accounts(db: Session, active_only: bool = True) -> Sequence[AccountOut]:
    dao = AccountDAO(db)
    accounts = dao.get_all_with_latest_balance(active_only=active_only)
    return [_account_to_out(acc) for acc in accounts]


def create_account(db: Session, data: AccountCreate) -> AccountOut:
    dao = AccountDAO(db)
    account = Account(**data.model_dump())
    created = dao.create(account)
    return _account_to_out(created)


def update_account(db: Session, account_id: int, data: AccountUpdate) -> AccountOut:
    dao = AccountDAO(db)
    account = dao.get_by_id_with_balances(account_id)
    if not account:
        raise ValueError(f"Account {account_id} not found")
    updated = dao.update(account, **data.model_dump(exclude_unset=True))
    return _account_to_out(updated)


def delete_account(db: Session, account_id: int) -> None:
    dao = AccountDAO(db)
    account = dao.get_by_id(account_id)
    if not account:
        raise ValueError(f"Account {account_id} not found")
    dao.delete(account)


def _account_to_out(account: Account) -> AccountOut:
    latest_balance = None
    if account.balances:
        sorted_balances = sorted(account.balances, key=lambda b: b.date, reverse=True)
        latest_balance = sorted_balances[0].amount
    return AccountOut(
        id=account.id,
        name=account.name,
        category=account.category,
        currency=account.currency,
        is_active=account.is_active,
        note=account.note,
        balance=latest_balance,
    )
