from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import database as db

router = APIRouter(prefix="/api/voter", tags=["Voter"])


class EligibilityCheckRequest(BaseModel):
    club_id: str
    student_id: str
    name: Optional[str] = None
    email: Optional[str] = None


class CastVoteRequest(BaseModel):
    club_id: str
    student_id: str
    candidate_id: str
    live_photo: Optional[str] = None
    id_card_photo: Optional[str] = None


@router.get("/clubs")
def get_voter_clubs():
    """
    Fetch all active clubs with candidate lists and real-time live turnout metrics.
    """
    try:
        clubs = db.get_clubs(active_only=True)
        total_votes = db.get_total_votes_count()

        results = []
        for club in clubs:
            candidates = db.get_candidates_by_club(club["id"])
            club_votes = sum(c["votes_count"] for c in candidates)
            results.append({
                "id": club["id"],
                "name": club["name"],
                "campus": club["campus"],
                "description": club["description"],
                "votes_cast": club_votes,
                "candidates": [
                    {
                        "id": c["id"],
                        "student_id": c["student_id"],
                        "name": c["student_name"],
                        "email": c["student_email"],
                        "department": c["student_department"],
                        "campus": c["student_campus"],
                        "votes": c["votes_count"]
                    }
                    for c in candidates
                ]
            })

        return {
            "success": True,
            "total_votes_cast": total_votes,
            "clubs": results
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/check-eligibility")
def check_eligibility(req: EligibilityCheckRequest):
    """
    Check if a student exists in the database and is eligible to vote in the selected club.
    """
    if not req.club_id:
        raise HTTPException(status_code=400, detail="Please select an election club.")
    if not req.student_id or not req.student_id.strip():
        raise HTTPException(status_code=400, detail="Student Enrollment ID is required.")

    student = db.get_student_by_id(req.student_id)
    if not student:
        raise HTTPException(
            status_code=404,
            detail=f"Student ID '{req.student_id}' not found in the campus registry. Please verify your ID."
        )

    club = db.get_club_by_id(req.club_id)
    if not club:
        raise HTTPException(status_code=404, detail="Selected election club does not exist.")

    # Duplicate Vote Check
    if db.has_student_voted_in_club(student["enrollment_id"], req.club_id):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"DUPLICATE_VOTE: Student '{student['name']}' ({student['enrollment_id']}) has already cast a vote in '{club['name']}'. Duplicate voting is strictly prohibited."
        )

    return {
        "success": True,
        "is_eligible": True,
        "student": {
            "enrollment_id": student["enrollment_id"],
            "name": student["name"],
            "email": student["email"],
            "department": student["department"],
            "campus": student["campus"]
        },
        "club_name": club["name"],
        "message": f"Verified! Student '{student['name']}' is eligible to vote in '{club['name']}'."
    }


@router.post("/cast-vote")
def cast_vote_endpoint(req: CastVoteRequest):
    """
    Atomically cast a vote in SQLite, increment candidate tally, and record student vote.
    """
    if not req.club_id or not req.student_id or not req.candidate_id:
        raise HTTPException(
            status_code=400,
            detail="club_id, student_id, and candidate_id are required to cast a vote."
        )

    try:
        vote_result = db.cast_vote(
            student_id=req.student_id,
            candidate_id=req.candidate_id
        )

        return {
            "success": True,
            "message": "Vote successfully cast and recorded in SQLite database!",
            "vote_details": {
                "receipt_id": vote_result["vote_id"],
                "student_id": vote_result["student_id"],
                "student_name": vote_result["student_name"],
                "student_email": vote_result["student_email"],
                "club_name": vote_result["club_name"],
                "candidate_name": vote_result["candidate_name"],
                "timestamp": vote_result["timestamp"]
            }
        }
    except ValueError as ve:
        err_msg = str(ve)
        if "DUPLICATE_VOTE" in err_msg:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=err_msg)
        elif "STUDENT_NOT_FOUND" in err_msg or "CANDIDATE_NOT_FOUND" in err_msg:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=err_msg)
        else:
            raise HTTPException(status_code=400, detail=err_msg)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Database transaction error: {str(e)}")
