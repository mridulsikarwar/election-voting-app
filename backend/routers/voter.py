import time
import threading
from typing import Optional
from fastapi import APIRouter, HTTPException, status, Query, Depends

from models.voter_models import (
    GoogleAuthRequest,
    EligibilityCheckRequest,
    CastMultiVoteRequest,
    CastVoteRequest,
)
import repositories as db
from core.auth import create_session_token, require_voter
from services.google_auth_service import verify_google_id_token
from services.ballot_service import build_student_ballot_payload

router = APIRouter(prefix="/api/voter", tags=["Voter"])

_CLUBS_CACHE = {}
_CLUBS_CACHE_LOCK = threading.Lock()
_CLUBS_CACHE_TTL = 4.0


# ============================================================================
# VOTER AUTHENTICATION & BALLOT GENERATION
# ============================================================================

@router.post("/google-login")
def google_login_endpoint(req: GoogleAuthRequest):
    """
    Authenticate student via verified Google OAuth2 ID token, look up campus, and restrict access to their campus ballot.
    STRICT ACCESS: Only pre-registered students in the SQLite database are allowed access.
    """
    token_payload = verify_google_id_token(req.id_token)
    verified_email = token_payload.get("email", "").strip().lower()
    
    if not verified_email:
        raise HTTPException(status_code=401, detail="Google token did not contain a valid email address.")

    student = db.get_student_by_email(verified_email)

    if not student:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access Denied: The Google account '{verified_email}' is not registered in the student database. Only pre-registered students authorized by the election administrator can vote."
        )

    payload = build_student_ballot_payload(student, extra_profile=token_payload)
    payload["token"] = create_session_token(
        email=verified_email,
        role="voter",
        student_id=student["enrollment_id"],
    )
    return payload


def _resolve_authenticated_student_id(voter_claims: dict, req_email: Optional[str] = None, req_student_id: Optional[str] = None, req_identifier: Optional[str] = None) -> str:
    claim_email = (voter_claims.get("sub") or "").strip().lower()
    claim_sid = (voter_claims.get("student_id") or "").strip()
    if req_email and req_email.strip().lower() != claim_email:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Session identity mismatch.")
    if req_student_id and req_student_id.strip().lower() != claim_sid.lower():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Session student ID mismatch.")
    if req_identifier:
        ident = req_identifier.strip().lower()
        if ident not in (claim_email, claim_sid.lower()):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Session identity mismatch.")
    return claim_sid


@router.post("/check-eligibility")
def check_eligibility(req: EligibilityCheckRequest, voter_claims: dict = Depends(require_voter)):
    """
    Return full campus-restricted ballot and voting history for the authenticated student.
    """
    student_id = _resolve_authenticated_student_id(voter_claims, req_email=req.email, req_student_id=req.student_id)
    student = db.get_student_by_email_or_id(student_id)
    if not student:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access Denied: Student record not found.",
        )

    return build_student_ballot_payload(student)


@router.get("/campus-ballot")
def get_campus_ballot(
    identifier: Optional[str] = Query(None, description="Student Email or Enrollment ID"),
    voter_claims: dict = Depends(require_voter),
):
    """
    Fetch seamless campus-specific ballot for the authenticated student.
    """
    student_id = _resolve_authenticated_student_id(voter_claims, req_identifier=identifier)
    student = db.get_student_by_email_or_id(student_id)
    if not student:
        raise HTTPException(status_code=404, detail="Student not found.")
    return build_student_ballot_payload(student)


@router.get("/clubs")
def get_voter_clubs(campus: Optional[str] = None):
    """
    Fetch active election clubs with candidate lists and real-time live turnout metrics, optionally filtered by campus.
    Uses a short 4s TTL in-memory cache so concurrent voters don't flood the DB pool.
    """
    cache_key = (campus or "__all__").strip().lower()
    now_ts = time.monotonic()
    with _CLUBS_CACHE_LOCK:
        cached = _CLUBS_CACHE.get(cache_key)
        if cached and (now_ts - cached[0]) < _CLUBS_CACHE_TTL:
            return cached[1]

    try:
        from collections import defaultdict
        clubs = db.get_clubs(active_only=True, campus=campus)
        total_votes = db.get_total_votes_count(campus=campus, min_age_seconds=15)
        all_candidates = db.get_all_candidates(campus=campus)

        candidates_by_club = defaultdict(list)
        for c in all_candidates:
            candidates_by_club[c["club_id"]].append({
                "id": c["id"],
                "club_id": c["club_id"],
                "student_id": c["student_id"],
                "name": c["student_name"],
                "email": c["student_email"],
                "department": c["student_department"],
                "campus": c["student_campus"],
                "position": c.get("position", "President"),
                "votes": c["votes_count"],
                "image_url": c.get("image_url") or "",
                "manifesto": c.get("manifesto") or ""
            })

        results = []
        for club in clubs:
            club_cands = candidates_by_club.get(club["id"], [])
            club_votes = sum(c["votes"] for c in club_cands)
            results.append({
                "id": club["id"],
                "name": club["name"],
                "campus": club["campus"],
                "description": club["description"],
                "votes_cast": club_votes,
                "candidates": club_cands
            })

        payload = {
            "success": True,
            "campus_filter": campus,
            "total_votes_cast": total_votes,
            "clubs": results
        }
        with _CLUBS_CACHE_LOCK:
            _CLUBS_CACHE[cache_key] = (time.monotonic(), payload)
        return payload
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


# ============================================================================
# BALLOT CASTING ENDPOINTS
# ============================================================================

@router.post("/cast-multi-vote")
def cast_multi_vote_endpoint(req: CastMultiVoteRequest, voter_claims: dict = Depends(require_voter)):
    """
    Seamless multi-club voting endpoint (requires authenticated voter session token):
    Allows the authenticated student to submit all their club candidate choices in one single atomic transaction.
    Enforces strict campus boundary and duplicate vote prevention.
    """
    identifier = _resolve_authenticated_student_id(voter_claims, req_email=req.email, req_student_id=req.student_id)
    
    if not req.votes or len(req.votes) == 0:
        raise HTTPException(status_code=400, detail="No candidate selections provided.")

    try:
        vote_payload = [{"club_id": v.club_id, "candidate_id": v.candidate_id, "position": v.position} for v in req.votes]
        result = db.cast_multi_votes(
            student_identifier=identifier,
            vote_selections=vote_payload
        )

        return {
            "success": True,
            "message": f"Successfully cast and recorded {result['total_clubs_voted']} votes across your campus clubs!",
            "receipt": result
        }
    except ValueError as ve:
        err_msg = str(ve)
        if "DUPLICATE_VOTE" in err_msg:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=err_msg)
        elif "CAMPUS_ACCESS_DENIED" in err_msg or "VOTING_STOPPED" in err_msg:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=err_msg)
        elif "STUDENT_NOT_FOUND" in err_msg or "CANDIDATE_NOT_FOUND" in err_msg or "CLUB_NOT_FOUND" in err_msg:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=err_msg)
        else:
            raise HTTPException(status_code=400, detail=err_msg)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database transaction error: {str(e)}")


@router.post("/cast-vote")
def cast_vote_endpoint(req: CastVoteRequest, voter_claims: dict = Depends(require_voter)):
    """
    Cast a single club vote (requires authenticated voter session token).
    """
    identifier = _resolve_authenticated_student_id(voter_claims, req_email=req.email, req_student_id=req.student_id)
    if not req.club_id or not req.candidate_id:
        raise HTTPException(
            status_code=400,
            detail="club_id, Gmail / student_id, and candidate_id are required to cast a vote."
        )

    try:
        vote_result = db.cast_vote(
            student_id=identifier,
            candidate_id=req.candidate_id
        )

        return {
            "success": True,
            "message": "Vote successfully cast and recorded in SQLite database!",
            "vote_details": {
                "receipt_id": vote_result["vote_id"],
                "voter_email": vote_result["student_email"] or identifier,
                "club_name": vote_result["club_name"],
                "position": vote_result.get("position", "President"),
                "timestamp": vote_result["timestamp"]
            }
        }
    except ValueError as ve:
        err_msg = str(ve)
        if "DUPLICATE_VOTE" in err_msg:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=err_msg)
        elif "CAMPUS_ACCESS_DENIED" in err_msg or "VOTING_STOPPED" in err_msg:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=err_msg)
        elif "STUDENT_NOT_FOUND" in err_msg or "CANDIDATE_NOT_FOUND" in err_msg:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=err_msg)
        else:
            raise HTTPException(status_code=400, detail=err_msg)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database transaction error: {str(e)}")
