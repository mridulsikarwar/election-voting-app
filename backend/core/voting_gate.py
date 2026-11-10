import time
import threading
from typing import Dict, Optional

_GATE_LOCK = threading.Lock()
# campus_name_lower -> {"is_active": bool, "stopped_at": Optional[float]}
_CAMPUS_GATE: Dict[str, Dict[str, object]] = {}
# student_identifier_lower -> campus_name_lower
_STUDENT_CAMPUS_CACHE: Dict[str, str] = {}


def _norm(value: Optional[str]) -> str:
    return (value or "").strip().lower()


def register_student_campus(identifier: Optional[str], campus_name: Optional[str]) -> None:
    ident_key = _norm(identifier)
    campus_key = _norm(campus_name)
    if not ident_key or not campus_key:
        return
    with _GATE_LOCK:
        _STUDENT_CAMPUS_CACHE[ident_key] = campus_key


def set_campus_voting_state(campus_name: str, is_active: bool) -> None:
    """
    Record an explicit admin/superadmin Start or Stop action.
    When stopping, stamps `stopped_at` so already-queued requests (submitted before this instant)
    can finish draining, while any new request arriving after this instant is rejected before queueing.
    """
    campus_key = _norm(campus_name)
    if not campus_key:
        return
    now = time.monotonic()
    with _GATE_LOCK:
        prev = _CAMPUS_GATE.get(campus_key)
        if is_active:
            _CAMPUS_GATE[campus_key] = {"is_active": True, "stopped_at": None}
        else:
            existing_stop = prev.get("stopped_at") if prev and not prev.get("is_active") else None
            _CAMPUS_GATE[campus_key] = {
                "is_active": False,
                "stopped_at": existing_stop if existing_stop is not None else now
            }


def sync_campus_voting_state(campus_name: str, is_active: bool) -> None:
    """
    Passive sync from DB reads. Does not invent a `stopped_at` timestamp if the campus was
    already stopped prior to process startup.
    """
    campus_key = _norm(campus_name)
    if not campus_key:
        return
    with _GATE_LOCK:
        if campus_key not in _CAMPUS_GATE:
            _CAMPUS_GATE[campus_key] = {"is_active": bool(is_active), "stopped_at": None}
        else:
            # Preserve existing stopped_at if already recorded as stopped
            prev = _CAMPUS_GATE[campus_key]
            if is_active:
                _CAMPUS_GATE[campus_key] = {"is_active": True, "stopped_at": None}
            elif prev.get("is_active"):
                _CAMPUS_GATE[campus_key] = {"is_active": False, "stopped_at": None}


def is_student_campus_stopped(student_identifier: Optional[str]) -> Optional[str]:
    """
    Fast pre-queue check: returns the stopped campus name if known to be stopped, else None.
    """
    ident_key = _norm(student_identifier)
    if not ident_key:
        return None
    with _GATE_LOCK:
        campus_key = _STUDENT_CAMPUS_CACHE.get(ident_key)
        if not campus_key:
            return None
        state = _CAMPUS_GATE.get(campus_key)
        if state and not state.get("is_active"):
            return campus_key
        return None


def should_allow_queued_vote(campus_name: str, db_is_active: bool, request_received_at: float) -> bool:
    """
    Decide whether a vote request that waited in the queue should be committed:
    - Always True if DB says voting is active.
    - If DB says stopped: True ONLY if this request arrived strictly before Admin clicked Stop.
    """
    if db_is_active:
        return True
    campus_key = _norm(campus_name)
    with _GATE_LOCK:
        state = _CAMPUS_GATE.get(campus_key)
        stopped_at = state.get("stopped_at") if state else None
        if stopped_at is not None and request_received_at < float(stopped_at):
            return True
        return False
