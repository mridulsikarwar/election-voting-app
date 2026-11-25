import os
import httpx
from typing import Dict, Any
from fastapi import HTTPException, status


def verify_google_id_token(id_token: str) -> Dict[str, Any]:
    """
    Cryptographically verify a Google OAuth2 ID Token via Google's official tokeninfo endpoint.
    Rejects unverified JWTs, plain emails, and dev tokens unless ALLOW_DEV_AUTH=true is explicitly set.
    """
    if not id_token or not id_token.strip():
        raise HTTPException(status_code=400, detail="Missing Google ID token.")

    token = id_token.strip()

    # Optional explicit local-only dev auth (strictly disabled unless ALLOW_DEV_AUTH=true)
    if os.getenv("ALLOW_DEV_AUTH", "").strip().lower() == "true" and token.startswith("dev:"):
        dev_email = token.split("dev:", 1)[1].strip().lower()
        if "@" in dev_email:
            return {
                "email": dev_email,
                "email_verified": True,
                "name": dev_email.split("@")[0].replace(".", " ").title(),
                "picture": None,
            }

    # Verify token directly with Google's OAuth2 tokeninfo endpoint
    try:
        with httpx.Client(timeout=8.0) as client:
            resp = client.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": token})
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reach Google authentication service. Please try again.",
        )

    if resp.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google credentials. Please sign in with Google again.",
        )

    payload = resp.json()
    email = (payload.get("email") or "").strip().lower()
    email_verified = payload.get("email_verified")
    is_verified = email_verified is True or str(email_verified).lower() == "true"

    if not email or not is_verified:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email is missing or unverified.",
        )

    # Verify token audience matches configured Google Client ID if set on the backend
    expected_client_id = (os.getenv("GOOGLE_CLIENT_ID") or os.getenv("VITE_GOOGLE_CLIENT_ID") or "").strip()
    if expected_client_id and payload.get("aud") != expected_client_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google token audience mismatch.",
        )

    return payload
