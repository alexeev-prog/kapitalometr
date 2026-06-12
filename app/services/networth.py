from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal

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

    current_total = _calculate_total_decimal(accounts)
    old_total = _calculate_total_decimal(accounts, as_of=start_date)

    current_f = float(current_total)
    old_f = float(old_total)

    change_abs = current_f - old_f
    change_pct = (
        (change_abs / old_f * 100.0)
        if old_f != 0.0
        else (100.0 if current_f > 0 else 0.0)
    )

    return NetWorthSummary(
        total=round(current_f, 2),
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

    points_by_date: dict[date, dict[str, Decimal]] = {}
    account_map = {a.id: a for a in accounts}

    for b in all_balances:
        acc = account_map[b.account_id]
        amount = Decimal(str(b.amount))
        if b.date not in points_by_date:
            points_by_date[b.date] = {}
        points_by_date[b.date][acc.category] = (
            points_by_date[b.date].get(acc.category, Decimal("0")) + amount
        )

    result: list[HistoryPoint] = []
    cumulative: dict[str, Decimal] = {}

    for d in sorted(points_by_date.keys()):
        for cat, amount in points_by_date[d].items():
            cumulative[cat] = cumulative.get(cat, Decimal("0")) + amount
        total = sum(cumulative.values(), Decimal("0"))
        result.append(
            HistoryPoint(
                date=d,
                total=float(total.quantize(Decimal("0.01"), ROUND_HALF_UP)),
                by_category={
                    k: float(v.quantize(Decimal("0.01"), ROUND_HALF_UP))
                    for k, v in cumulative.items()
                },
            )
        )

    return result


def get_breakdown(
    db: Session,
    by: str = "category",
    include_archived: bool = False,
) -> list[Breakdown]:
    accounts = _get_filtered_accounts(db, None, include_archived)
    grouped: dict[str, Decimal] = {}
    total = Decimal("0")

    for acc in accounts:
        if not acc.balances:
            continue
        latest = max(acc.balances, key=lambda b: b.date)
        amount = Decimal(str(latest.amount))
        key = acc.category if by == "category" else acc.currency
        grouped[key] = grouped.get(key, Decimal("0")) + amount
        total += amount

    result = []
    for k, v in sorted(grouped.items(), key=lambda x: float(x[1]), reverse=True):
        v_f = float(v.quantize(Decimal("0.01"), ROUND_HALF_UP))
        pct = (
            float((v / total * Decimal("100")).quantize(Decimal("0.01"), ROUND_HALF_UP))
            if total > 0
            else 0.0
        )
        result.append(Breakdown(label=k, amount=v_f, percentage=pct))

    return result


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

    monthly_totals: dict[str, Decimal] = {}
    account_map = {a.id: a for a in accounts}

    for b in all_balances:
        acc = account_map[b.account_id]
        amount = Decimal(str(b.amount))
        month_key = b.date.strftime("%Y-%m")
        monthly_totals[month_key] = monthly_totals.get(month_key, Decimal("0")) + amount

    result: list[MonthlyChange] = []
    prev_total = Decimal("0")
    for month_key in sorted(monthly_totals.keys()):
        current = monthly_totals[month_key]
        change = current - prev_total
        change_f = float(change.quantize(Decimal("0.01"), ROUND_HALF_UP))
        result.append(
            MonthlyChange(
                month=month_key,
                change=change_f,
                inflow=round(max(change_f, 0.0), 2),
                outflow=round(abs(min(change_f, 0.0)), 2),
            )
        )
        prev_total = current

    return result


def _calculate_total_decimal(accounts, as_of: date | None = None) -> Decimal:
    total = Decimal("0")
    for acc in accounts:
        relevant = acc.balances
        if as_of:
            relevant = [b for b in relevant if b.date <= as_of]
        if not relevant:
            continue
        latest = max(relevant, key=lambda b: b.date)
        total += Decimal(str(latest.amount))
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
