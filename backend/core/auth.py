import os
import hmac
import json
import time
import base64
import hashlib
import secrets
import threading
from typing import Optional, Dict, Any
from fastapi import Header, HTTPException, status

from core.database import get_db
import repositories as db

# Use configured AUTH_SECRET / SESSION_SECRET if provided; otherwise persist a shared
# secret in the database so multiple workers/restarts verify each other's tokens.
_EPHEMERAL_SECRET = secrets.token_hex(32)
_CACHED_DB_SECRET: Optional[str] = None
_SECRET_LOCK = threading.Lock()
_AUTH_SECRET_KEY = "auth_signing_secret"
TOKEN_TTL_SECONDS = 12 * 60 * 60  # 12 hours


def _load_or_create_db_secret() -> Optional[str]:
    global _CACHED_DB_SECRET
    if _CACHED_DB_SECRET:
        return _CACHED_DB_SECRET

    with _SECRET_LOCK:
        if _CACHED_DB_SECRET:
            return _CACHED_DB_SECRET
        try:
            with get_db() as conn:
                try:
                    row = conn.execute(
                        "SELECT setting_value FROM app_settings WHERE setting_key = ?",
                        (_AUTH_SECRET_KEY,),
                    ).fetchone()
                except Exception:
                    conn.rollback()
                    conn.execute(
                        """
                        CREATE TABLE IF NOT EXISTS app_settings (
                            setting_key TEXT PRIMARY KEY,
                            setting_value TEXT NOT NULL,
                            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                        );
                        """
                    )
                    conn.commit()
                    row = conn.execute(
                        "SELECT setting_value FROM app_settings WHERE setting_key = ?",
                        (_AUTH_SECRET_KEY,),
                    ).fetchone()

                if row and row["setting_value"]:
                    _CACHED_DB_SECRET = str(row["setting_value"]).strip()
                    return _CACHED_DB_SECRET

                generated = secrets.token_hex(32)
                conn.execute(
                    "INSERT OR IGNORE INTO app_settings (setting_key, setting_value) VALUES (?, ?)",
                    (_AUTH_SECRET_KEY, generated),
                )
                conn.commit()

                row = conn.execute(
                    "SELECT setting_value FROM app_settings WHERE setting_key = ?",
                    (_AUTH_SECRET_KEY,),
                ).fetchone()
                if row and row["setting_value"]:
                    _CACHED_DB_SECRET = str(row["setting_value"]).strip()
                    return _CACHED_DB_SECRET
        except Exception as exc:
            print(f"[AUTH] Shared DB signing secret fallback notice: {exc}")
    return None


def _get_signing_secret() -> bytes:
    secret = (os.getenv("AUTH_SECRET") or os.getenv("SESSION_SECRET") or "").strip()
    if not secret:
        secret = _load_or_create_db_secret() or _EPHEMERAL_SECRET
    return secret.encode("utf-8")


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    padded = text + "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode(padded.encode("ascii"))


def create_session_token(
    email: str,
    role: str,
    student_id: Optional[str] = None,
    ttl_seconds: int = TOKEN_TTL_SECONDS,
) -> str:
    """
    Create an HMAC-SHA256 signed session token containing verified user claims.
    """
    now = int(time.time())
    payload: Dict[str, Any] = {
        "sub": email.strip().lower(),
        "role": role.strip().lower(),
        "iat": now,
        "exp": now + ttl_seconds,
    }
    if student_id:
        payload["student_id"] = student_id.strip()

    payload_bytes = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    payload_b64 = _b64url_encode(payload_bytes)
    sig = hmac.new(_get_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def verify_session_token(token: str) -> Dict[str, Any]:
    """
    Verify HMAC-SHA256 signature and expiration of a signed session token.
    """
    if not token or "." not in token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in with Google.",
        )

    parts = token.strip().split(".", 1)
    if len(parts) != 2:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid session token format.",
        )

    payload_b64, sig_b64 = parts
    expected_sig = hmac.new(_get_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    try:
        provided_sig = _b64url_decode(sig_b64)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid session token signature.",
        )

    if not hmac.compare_digest(expected_sig, provided_sig):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session. Please sign in again.",
        )

    try:
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Corrupted session token.",
        )

    if int(payload.get("exp", 0)) < int(time.time()):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please sign in with Google again.",
        )

    return payload


def _extract_bearer_token(authorization: Optional[str]) -> str:
    if not authorization:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing Authorization header. Please sign in with Google.",
        )
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Authorization header. Expected Bearer token.",
        )
    return parts[1].strip()


def require_voter(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    token = _extract_bearer_token(authorization)
    claims = verify_session_token(token)
    if claims.get("role") != "voter" or not claims.get("student_id"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Voter session required.",
        )
    return claims


def require_admin(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    token = _extract_bearer_token(authorization)
    claims = verify_session_token(token)
    if claims.get("role") not in ("admin", "superadmin"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required.",
        )
    admin = db.get_admin_by_email(claims.get("sub", ""))
    if not admin:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Administrator account is no longer active.",
        )
    return claims


def require_superadmin(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    token = _extract_bearer_token(authorization)
    claims = verify_session_token(token)
    if claims.get("role") != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superadmin privileges required.",
        )
    admin = db.get_admin_by_email(claims.get("sub", ""))
    if not admin or (admin.get("role") or "").strip().lower() != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Superadmin account is inactive or lacks privileges.",
        )
    return claims
