"""Fail-closed one-shot authorization producer for the MT5 DEMO executor."""
from __future__ import annotations

import os
import re
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

_LOCK = threading.Lock()
_TIMEFRAMES = {"M1", "M5", "M15", "M30", "H1", "H4", "D1"}
_SYMBOL = re.compile(r"^[A-Za-z0-9._-]{1,32}$")
_FILE_NAME = "AL_GOLD_CONSENSUS.txt"


def issue_consensus_authorization(*, symbol: str, timeframe: str,
                                  modules: list[dict[str, Any]],
                                  consensus: dict[str, Any],
                                  common_files_dir: str | None = None,
                                  now: float | None = None) -> dict[str, Any]:
    """Write a one-use authorization only when every independent gate passes.

    The News module must explicitly report available=True and status=CLEAR.
    The current backend has no calendar adapter, so it deliberately cannot
    satisfy this condition and therefore cannot authorize an entry.
    """
    directory = common_files_dir or os.getenv("MT5_COMMON_FILES_DIR", "")
    if not directory:
        return {"issued": False, "reason": "MT5_COMMON_FILES_DIR sozlanmagan."}

    target_dir = Path(directory).expanduser()
    if not target_dir.is_dir():
        return {"issued": False, "reason": "MT5 Common Files papkasi topilmadi."}
    target = target_dir / _FILE_NAME

    # Revoke any previous token before evaluating this snapshot. An old
    # authorization must never survive a newer blocked/failed analysis.
    with _LOCK:
        try:
            target.unlink(missing_ok=True)
        except OSError:
            return {"issued": False, "reason": "Eski ruxsat faylini bekor qilib bo'lmadi."}

        symbol = str(symbol).strip()
        timeframe = str(timeframe).upper().strip()
        if not _SYMBOL.fullmatch(symbol) or "|" in symbol or timeframe not in _TIMEFRAMES:
            return {"issued": False, "reason": "Symbol yoki timeframe noto'g'ri."}

        decision = consensus.get("decision")
        if decision not in ("BUY_BIAS", "SELL_BIAS"):
            return {"issued": False, "reason": "Modullar umumiy yo'nalish bo'yicha kelishmadi."}

        directional = {
            str(item.get("module", ""))
            for item in modules
            if item.get("available") is True
            and item.get("direction") in ("BUY", "SELL")
            and item.get("direction") == ("BUY" if decision == "BUY_BIAS" else "SELL")
        }
        count = len(directional)
        if count < 3 or int(consensus.get("valid_directional_modules", 0)) < 3:
            return {"issued": False, "reason": "Kamida 3 ta faol yo'nalish moduli tasdiqlamadi."}

        risk = next((m for m in modules if m.get("module") == "Risk Guard AI"), None)
        if not risk or risk.get("available") is not True or risk.get("status") != "PASS":
            return {"issued": False, "reason": "Risk Guard PASS emas."}

        news = next((m for m in modules if m.get("module") == "News AI"), None)
        if not news or news.get("available") is not True or news.get("status") != "CLEAR":
            return {"issued": False, "reason": "News CLEAR tasdiqlanmagan; iqtisodiy kalendar darvozasi yopiq."}

        stamp = int(time.time() if now is None else now)
        timeframe_code = f"PERIOD_{timeframe}"
        payload = f"{stamp}|{symbol}|{timeframe_code}|{decision}|{count}|PASS|CLEAR\n"
        fd, temporary = tempfile.mkstemp(prefix=".al-gold-consensus-", dir=str(target_dir), text=True)
        try:
            with os.fdopen(fd, "w", encoding="ascii", newline="\n") as stream:
                stream.write(payload)
                stream.flush()
                os.fsync(stream.fileno())
            os.replace(temporary, target)
        except Exception:
            try:
                os.unlink(temporary)
            except OSError:
                pass
            return {"issued": False, "reason": "Ruxsat faylini xavfsiz yozib bo'lmadi."}

        return {"issued": True, "expires_in_seconds": 90,
                "symbol": symbol, "timeframe": timeframe_code,
                "direction": decision, "directional_modules": count,
                "execution_enabled": False}
