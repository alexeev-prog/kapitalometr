from datetime import date, timedelta

from dateutil.relativedelta import relativedelta
from sqlalchemy.orm import Session

from app.database.dao import AccountDAO, BalanceDAO
from app.schemas.networth import (
    Breakdown,
    HistoryPoint,
    MonthlyChange,
    NetWorthSummary,
)


def get_summary(db: Session, period: str = "1m") -> NetWorthSummary:
    dao = AccountDAO(db)
    accounts = dao.get_all_with_latest_balance(active_only=True)

    now = date.today()
    period_deltas = {"1m": 30, "3m": 90, "6m": 180, "1y": 365}
    if period in period_deltas:
        start_date = now - timedelta(days=period_deltas[period])
    else:
        start_date = date.min

    current_total = _calculate_total(accounts)
    old_total = _calculate_total(accounts, as_of=start_date)

    change_abs = current_total - old_total
    change_pct = (change_abs / old_total * 100) if old_total else 0.0

    return NetWorthSummary(
        total=round(current_total, 2),
        change_absolute=round(change_abs, 2),
        change_percent=round(change_pct, 2),
        period=period,
    )


def get_history(
    db: Session,
    months: int = 12,
    categories: list[str] | None = None,
    include_archived: bool = False,
) -> list[HistoryPoint]:
    accounts = _get_filtered_accounts(db, categories, include_archived)
    if not accounts:
        return []

    balances_dao = BalanceDAO(db)
    all_balances = balances_dao.get_history(
        account_ids=[a.id for a in accounts],
        date_from=date.today() - relativedelta(months=months),
    )

    points_by_date: dict[date, dict[str, float]] = {}
    account_map = {a.id: a for a in accounts}

    for b in all_balances:
        acc = account_map[b.account_id]
        if b.date not in points_by_date:
            points_by_date[b.date] = {}
        points_by_date[b.date][acc.category] = (
            points_by_date[b.date].get(acc.category, 0) + b.amount
        )

    result: list[HistoryPoint] = []
    cumulative: dict[str, float] = {}

    for d in sorted(points_by_date.keys()):
        for cat, amount in points_by_date[d].items():
            cumulative[cat] = cumulative.get(cat, 0) + amount
        result.append(
            HistoryPoint(
                date=d,
                total=round(sum(cumulative.values()), 2),
                by_category={k: round(v, 2) for k, v in cumulative.items()},
            )
        )

    return result


def get_breakdown(
    db: Session,
    by: str = "category",
    include_archived: bool = False,
) -> list[Breakdown]:
    accounts = _get_filtered_accounts(db, None, include_archived)
    grouped: dict[str, float] = {}
    total = 0.0

    for acc in accounts:
        if not acc.balances:
            continue
        latest = max(acc.balances, key=lambda b: b.date)
        key = acc.category if by == "category" else acc.currency
        grouped[key] = grouped.get(key, 0) + latest.amount
        total += latest.amount

    return [
        Breakdown(
            label=k,
            amount=round(v, 2),
            percentage=round(v / total * 100, 2) if total else 0.0,
        )
        for k, v in sorted(grouped.items(), key=lambda x: x[1], reverse=True)
    ]


def get_monthly_change(
    db: Session,
    months: int = 12,
) -> list[MonthlyChange]:
    accounts = _get_filtered_accounts(db, None, include_archived=False)
    balances_dao = BalanceDAO(db)

    start = date.today().replace(day=1) - relativedelta(months=months)
    all_balances = balances_dao.get_history(
        account_ids=[a.id for a in accounts], date_from=start
    )

    monthly_totals: dict[str, float] = {}

    for b in all_balances:
        month_key = b.date.strftime("%Y-%m")
        monthly_totals[month_key] = monthly_totals.get(month_key, 0) + b.amount

    result: list[MonthlyChange] = []
    prev_total = 0.0
    for month_key in sorted(monthly_totals.keys()):
        current = monthly_totals[month_key]
        change = current - prev_total
        result.append(
            MonthlyChange(
                month=month_key,
                change=round(change, 2),
                inflow=round(max(change, 0), 2),
                outflow=round(abs(min(change, 0)), 2),
            )
        )
        prev_total = current

    return result


def _calculate_total(accounts, as_of: date | None = None) -> float:
    total = 0.0
    for acc in accounts:
        relevant = acc.balances
        if as_of:
            relevant = [b for b in relevant if b.date <= as_of]
        if not relevant:
            continue
        latest = max(relevant, key=lambda b: b.date)
        total += latest.amount
    return total


def _get_filtered_accounts(
    db: Session,
    categories: list[str] | None,
    include_archived: bool,
):
    dao = AccountDAO(db)
    accounts = dao.get_all_with_latest_balance(active_only=not include_archived)
    if categories:
        accounts = [a for a in accounts if a.category in categories]
    return accounts
