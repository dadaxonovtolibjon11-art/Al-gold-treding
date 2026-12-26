"""Pre-trade risk sizing primitives. No broker orders are sent here."""
from __future__ import annotations

import math
from decimal import Decimal


def calculate_volume(*, equity: float, risk_percent: float, loss_per_lot: float,
                     volume_min: float, volume_max: float, volume_step: float) -> dict:
    """Size volume from broker-calculated loss for 1 lot at the proposed SL.

    loss_per_lot must be the absolute account-currency loss returned by MT5
    OrderCalcProfit for 1.0 lot between entry and stop. Never rounds upward.
    """
    values = (equity, risk_percent, loss_per_lot, volume_min, volume_max, volume_step)
    if not all(math.isfinite(float(v)) for v in values):
        raise ValueError("All risk inputs must be finite numbers")
    if equity <= 0 or not 0 < risk_percent <= 2.0:
        raise ValueError("Risk must be greater than 0 and no more than 2%")
    if loss_per_lot <= 0 or volume_min <= 0 or volume_max < volume_min or volume_step <= 0:
        raise ValueError("Invalid broker loss or volume constraints")

    risk_budget = equity * risk_percent / 100.0
    # Align the broker maximum down to a valid step; never clamp to an invalid lot.
    max_aligned = math.floor((volume_max + 1e-12) / volume_step) * volume_step
    raw_volume = min(risk_budget / loss_per_lot, max_aligned)
    steps = math.floor((raw_volume + 1e-12) / volume_step)
    # Decimal handles broker steps such as 0.00001 without float-format errors.
    precision = max(0, min(10, -Decimal(str(volume_step)).normalize().as_tuple().exponent))
    volume = round(steps * volume_step, precision)
    if volume < volume_min:
        return {
            "approved": False, "volume": 0.0, "risk_budget": round(risk_budget, 8),
            "estimated_loss": 0.0,
            "reason": "Minimum broker volume would exceed the configured risk budget.",
        }
    volume = min(volume, volume_max)
    estimated_loss = volume * loss_per_lot
    if estimated_loss > risk_budget + 1e-8:
        return {"approved": False, "volume": 0.0, "risk_budget": round(risk_budget, 8),
                "estimated_loss": round(estimated_loss, 8),
                "reason": "Calculated volume exceeds risk budget; order blocked."}
    return {"approved": True, "volume": volume, "risk_budget": round(risk_budget, 8),
            "estimated_loss": round(estimated_loss, 8), "reason": "Risk sizing passed."}
