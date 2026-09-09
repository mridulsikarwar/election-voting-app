from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
import database as db

router = APIRouter(prefix="/api/admin", tags=["Admin"])


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class AddClubRequest(BaseModel):
    name: str
    campus: str
    description: Optional[str] = None


class UpdateClubRequest(BaseModel):
    name: Optional[str] = None
    campus: Optional[str] = None
    description: Optional[str] = None
    is_active: Optional[int] = None


class AddStudentRequest(BaseModel):
    enrollment_id: str
    name: str
    email: Optional[str] = None
    department: Optional[str] = None
    campus: str = "Main Campus"


class AddCandidateRequest(BaseModel):
    student_id: str
    club_id: str


@router.post("/login")
def admin_login(req: AdminLoginRequest):
    """
    Authenticate election admin credentials against SQLite database.
    """
    if not req.username or not req.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username and password are required."
        )

    admin = db.authenticate_admin(req.username, req.password)
    if not admin:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Admin credentials. Please check your username and password."
        )

    return {
        "success": True,
        "message": "Admin authentication successful",
        "admin": {
            "id": admin["id"],
            "username": admin["username"],
            "role": "admin"
        }
    }


@router.get("/dashboard-data")
def get_admin_dashboard_data():
    """
    Fetch comprehensive dashboard metrics, active club leaderboards, registered students, and voter turnout records.
    """
    try:
        clubs = db.get_clubs(active_only=False)
        students = db.get_students()
        total_votes = db.get_total_votes_count()
        voter_logs = db.get_all_votes_with_details()

        clubs_with_candidates = []
        for club in clubs:
            candidates = db.get_candidates_by_club(club["id"])
            club_votes = sum(c["votes_count"] for c in candidates)
            clubs_with_candidates.append({
                "id": club["id"],
                "name": club["name"],
                "campus": club["campus"],
                "description": club["description"],
                "is_active": club["is_active"],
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
            "total_votes": total_votes,
            "total_students": len(students),
            "total_clubs": len(clubs),
            "clubs": clubs_with_candidates,
            "students": students,
            "voter_logs": voter_logs
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@router.post("/add-club")
def add_club_endpoint(req: AddClubRequest):
    """
    Create a new election club in SQLite.
    """
    if not req.name or not req.name.strip():
        raise HTTPException(status_code=400, detail="Club Name is required.")
    if not req.campus or not req.campus.strip():
        raise HTTPException(status_code=400, detail="Campus is required.")

    try:
        club = db.add_club(
            name=req.name,
            campus=req.campus,
            description=req.description
        )
        return {
            "success": True,
            "message": f"Club '{club['name']}' created successfully.",
            "club": club
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.put("/update-club/{club_id}")
def update_club_endpoint(club_id: str, req: UpdateClubRequest):
    """
    Update club settings and active status.
    """
    try:
        updated = db.update_club(
            club_id=club_id,
            name=req.name,
            campus=req.campus,
            description=req.description,
            is_active=req.is_active
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Club not found.")
        return {
            "success": True,
            "message": f"Club '{updated['name']}' updated successfully.",
            "club": updated
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/add-student")
def add_student_endpoint(req: AddStudentRequest):
    """
    Register a new student in the SQLite registry.
    """
    if not req.enrollment_id or not req.enrollment_id.strip():
        raise HTTPException(status_code=400, detail="Enrollment ID / Student ID is required.")
    if not req.name or not req.name.strip():
        raise HTTPException(status_code=400, detail="Student Name is required.")

    existing = db.get_student_by_id(req.enrollment_id)
    if existing:
        raise HTTPException(status_code=409, detail=f"Student ID '{req.enrollment_id}' already registered.")

    try:
        student = db.add_student(
            enrollment_id=req.enrollment_id,
            name=req.name,
            email=req.email,
            department=req.department,
            campus=req.campus
        )
        return {
            "success": True,
            "message": f"Student '{student['name']}' registered successfully.",
            "student": student
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/add-candidate")
def add_candidate_endpoint(req: AddCandidateRequest):
    """
    Assign a registered student as a candidate for an election club.
    """
    if not req.student_id or not req.club_id:
        raise HTTPException(status_code=400, detail="Student ID and Club ID are required.")

    try:
        candidate = db.add_candidate(
            student_id=req.student_id,
            club_id=req.club_id
        )
        return {
            "success": True,
            "message": f"Candidate registered successfully.",
            "candidate": candidate
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        if "UNIQUE constraint failed: candidates.student_id" in str(e):
            raise HTTPException(
                status_code=409, 
                detail=f"Student '{req.student_id}' is already registered as a candidate in an election."
            )
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/delete-candidate/{candidate_id}")
def delete_candidate_endpoint(candidate_id: str):
    """
    Remove a candidate from an election.
    """
    success = db.delete_candidate(candidate_id)
    if not success:
        raise HTTPException(status_code=404, detail="Candidate not found.")
    return {
        "success": True,
        "message": "Candidate removed successfully."
    }
