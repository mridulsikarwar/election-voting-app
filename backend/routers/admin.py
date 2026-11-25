from typing import Optional
from fastapi import APIRouter, HTTPException, status, Query, File, UploadFile, Depends

from models.admin_models import (
    GoogleAuthRequest,
    AddCampusRequest,
    UpdateCampusRequest,
    AddClubRequest,
    UpdateClubRequest,
    AddStudentRequest,
    BulkStudentUploadRequest,
    AddCandidateRequest,
    UpdateCandidateRequest,
)
from core.auth import create_session_token, require_admin
from services.google_auth_service import verify_google_id_token
from services.cloudinary_service import (
    upload_image_to_cloudinary,
    is_cloudinary_configured,
    get_cloudinary_config
)
import repositories as db

router = APIRouter(prefix="/api/admin", tags=["Admin"])
protected_router = APIRouter(dependencies=[Depends(require_admin)])


# ============================================================================
# ADMIN AUTHENTICATION (GOOGLE OAUTH ONLY)
# ============================================================================

@router.post("/google-login")
def admin_google_login(req: GoogleAuthRequest):
    """
    Authenticate election admin/faculty via verified Google OAuth ID Token.
    Checks if the Google account email is an authorized election officer/administrator in SQLite.
    """
    token_data = verify_google_id_token(req.id_token)
    email = token_data.get("email", "").lower()
    
    admin = db.get_admin_by_email(email)
    if not admin:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Google account '{email}' is not authorized as an Election Administrator. Please submit an Admin Request or sign in with an authorized account."
        )

    token = create_session_token(
        email=admin["email"],
        role=admin.get("role", "admin"),
    )

    return {
        "success": True,
        "message": f"Welcome, {admin.get('full_name') or email}!",
        "token": token,
        "admin": {
            "id": admin["id"],
            "email": admin["email"],
            "full_name": admin.get("full_name") or email.split('@')[0].title(),
            "role": admin.get("role", "admin")
        }
    }



# ============================================================================
# CAMPUS MANAGEMENT ENDPOINTS
# ============================================================================

@protected_router.get("/campuses")
def get_campuses_endpoint(active_only: bool = False):
    """
    List all university campuses with summary counts for students, clubs, and candidate registries.
    """
    try:
        campuses = db.get_campuses(active_only=active_only)
        return {
            "success": True,
            "total_campuses": len(campuses),
            "campuses": campuses
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/add-campus")
def add_campus_endpoint(req: AddCampusRequest):
    """
    Register a new campus location in the SQLite database.
    """
    if not req.name or not req.name.strip():
        raise HTTPException(status_code=400, detail="Campus Name is required.")
    if not req.code or not req.code.strip():
        raise HTTPException(status_code=400, detail="Campus Code is required (e.g. MAIN, NORTH).")

    try:
        campus = db.add_campus(
            name=req.name,
            code=req.code,
            location=req.location,
            description=req.description,
            is_voting_active=req.is_voting_active if req.is_voting_active is not None else 1
        )
        return {
            "success": True,
            "message": f"Campus '{campus['name']}' registered successfully.",
            "campus": campus
        }
    except Exception as e:
        if "UNIQUE constraint failed" in str(e):
            raise HTTPException(status_code=409, detail="A campus with this name or code already exists.")
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.put("/update-campus/{campus_id}")
def update_campus_endpoint(campus_id: str, req: UpdateCampusRequest):
    """
    Update campus details, active status, or voting status.
    """
    try:
        updated = db.update_campus(
            campus_id=campus_id,
            name=req.name,
            code=req.code,
            location=req.location,
            description=req.description,
            is_active=req.is_active,
            is_voting_active=req.is_voting_active
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Campus not found.")
        return {
            "success": True,
            "message": f"Campus '{updated['name']}' updated successfully.",
            "campus": updated
        }
    except HTTPException:
        raise
    except Exception as e:
        err_msg = str(e).lower()
        if "unique constraint" in err_msg or "duplicate key" in err_msg:
            raise HTTPException(status_code=409, detail="A campus with this name or code already exists.")
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/campuses/{campus_id}/toggle-voting")
def toggle_campus_voting_endpoint(campus_id: str, is_voting_active: Optional[int] = Query(None, description="1 to start voting, 0 to stop voting, or omit to toggle")):
    """
    Start or stop voting independently for a specific campus.
    """
    try:
        updated = db.toggle_campus_voting(campus_id, is_voting_active=is_voting_active)
        if not updated:
            raise HTTPException(status_code=404, detail="Campus not found.")
        
        status_text = "started (active)" if updated.get("is_voting_active", 1) == 1 else "stopped (closed)"
        return {
            "success": True,
            "message": f"Voting for campus '{updated['name']}' has been {status_text}.",
            "campus": updated
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.delete("/delete-campus/{campus_id}")
def delete_campus_endpoint(campus_id: str, force: bool = Query(False, description="Force delete campus and any enrolled students")):
    """
    Delete a campus and cleanly cascade-remove its associated clubs and candidates.
    """
    try:
        success = db.delete_campus(campus_id, force=force)
        if not success:
            raise HTTPException(status_code=404, detail="Campus not found.")
        return {
            "success": True,
            "message": "Campus and associated clubs deleted successfully."
        }
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# DASHBOARD OVERVIEW & ANALYTICS
# ============================================================================

@protected_router.get("/dashboard-data")
def get_admin_dashboard_data(
    campus: Optional[str] = Query(None, description="Optional campus filter"),
    min_age_seconds: int = Query(0, description="Minimum age in seconds (0 for live updates)")
):
    """
    Fetch comprehensive dashboard metrics, campuses list, active club leaderboards, registered students, and voter turnout records.
    Optimized for lightning-fast sub-50ms execution with 0s live updates.
    """
    try:
        from collections import defaultdict
        campuses = db.get_campuses(active_only=False)
        clubs = db.get_clubs(active_only=False, campus=campus)
        students = db.get_students(campus=campus)
        total_votes = db.get_total_votes_count(campus=campus, min_age_seconds=min_age_seconds)
        voter_logs = db.get_all_votes_with_details(campus=campus, min_age_seconds=min_age_seconds)
        all_candidates = db.get_all_candidates(campus=campus, min_age_seconds=min_age_seconds)

        # In-memory grouping of candidates by club_id
        candidates_by_club = defaultdict(list)
        for c in all_candidates:
            candidates_by_club[c["club_id"]].append({
                "id": c["id"],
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

        clubs_with_candidates = []
        for club in clubs:
            cands = candidates_by_club.get(club["id"], [])
            pres_cands = [c for c in cands if c.get("position") == "President"]
            vp_cands = [c for c in cands if c.get("position") == "Vice President"]
            pres_votes = sum(c["votes"] for c in pres_cands)
            vp_votes = sum(c["votes"] for c in vp_cands)
            club_votes = sum(c["votes"] for c in cands)

            clubs_with_candidates.append({
                "id": club["id"],
                "name": club["name"],
                "campus": club["campus"],
                "description": club["description"],
                "is_active": club["is_active"],
                "votes_cast": club_votes,
                "president_votes": pres_votes,
                "vice_president_votes": vp_votes,
                "candidates": cands,
                "president_candidates": pres_cands,
                "vice_president_candidates": vp_cands
            })

        total_president_votes = sum(1 for v in voter_logs if "vice" not in (v.get("position") or "").strip().lower())
        total_vice_president_votes = sum(1 for v in voter_logs if "vice" in (v.get("position") or "").strip().lower())

        # Enrich campuses with differentiated president and vice president vote counts
        for camp in campuses:
            camp_name = camp.get("name", "").strip().lower()
            camp["president_votes"] = sum(
                1 for v in voter_logs 
                if (v.get("student_campus") or "").strip().lower() == camp_name 
                and "vice" not in (v.get("position") or "").strip().lower()
            )
            camp["vice_president_votes"] = sum(
                1 for v in voter_logs 
                if (v.get("student_campus") or "").strip().lower() == camp_name 
                and "vice" in (v.get("position") or "").strip().lower()
            )

        all_students_master = students if not campus else db.get_students()
        all_clubs_master = clubs if not campus else db.get_clubs(active_only=False)

        return {
            "success": True,
            "selected_campus_filter": campus,
            "total_votes": total_votes,
            "total_president_votes": total_president_votes,
            "total_vice_president_votes": total_vice_president_votes,
            "total_campuses": len(campuses),
            "total_students": len(students),
            "total_clubs": len(clubs),
            "campuses": campuses,
            "clubs": clubs_with_candidates,
            "students": students,
            "voter_logs": voter_logs,
            "all_campuses": campuses,
            "all_clubs": all_clubs_master,
            "all_students": all_students_master
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


# ============================================================================
# ENTITY MANAGEMENT (CLUBS, CANDIDATES, STUDENTS)
# ============================================================================

@protected_router.post("/add-club")
def add_club_endpoint(req: AddClubRequest):
    """
    Create a new election club in SQLite assigned to a specific campus.
    """
    if not req.name or not req.name.strip():
        raise HTTPException(status_code=400, detail="Club Name is required.")
    if not req.campus or not req.campus.strip():
        raise HTTPException(status_code=400, detail="Campus is required.")

    campus = db.get_campus_by_id(req.campus)
    campus_name = campus["name"] if campus else req.campus.strip()

    try:
        club = db.add_club(
            name=req.name,
            campus=campus_name,
            description=req.description
        )
        return {
            "success": True,
            "message": f"Club '{club['name']}' created successfully for {club['campus']}.",
            "club": club
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.put("/update-club/{club_id}")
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


@protected_router.put("/toggle-club/{club_id}")
def toggle_club_endpoint(club_id: str, is_active: Optional[int] = Query(None)):
    """
    Toggle or set club connected / active status for its campus.
    """
    try:
        updated = db.toggle_club_status(club_id=club_id, is_active=is_active)
        if not updated:
            raise HTTPException(status_code=404, detail="Club not found.")
        status_text = "connected & active" if updated["is_active"] == 1 else "disabled & disconnected"
        return {
            "success": True,
            "message": f"Club '{updated['name']}' is now {status_text}.",
            "club": updated
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.delete("/delete-club/{club_id}")
def delete_club_endpoint(club_id: str):
    """
    Delete a specific club and its candidate associations.
    """
    try:
        deleted = db.delete_club(club_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Club not found.")
        return {
            "success": True,
            "message": "Club and candidate associations removed successfully."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/add-student")
def add_student_endpoint(req: AddStudentRequest):
    """
    Register a new student in the SQLite registry linked to a campus.
    """
    if not req.enrollment_id or not req.enrollment_id.strip():
        raise HTTPException(status_code=400, detail="Enrollment ID / Student ID is required.")
    if not req.name or not req.name.strip():
        raise HTTPException(status_code=400, detail="Student Name is required.")
    if not req.campus or not req.campus.strip():
        raise HTTPException(status_code=400, detail="Campus is required.")

    existing = db.get_student_by_id(req.enrollment_id)
    if existing:
        raise HTTPException(status_code=409, detail=f"Student ID '{req.enrollment_id}' already registered.")

    campus = db.get_campus_by_id(req.campus)
    campus_name = campus["name"] if campus else req.campus.strip()

    try:
        student = db.add_student(
            enrollment_id=req.enrollment_id,
            name=req.name,
            email=req.email,
            department=req.department,
            campus=campus_name
        )
        return {
            "success": True,
            "message": f"Student '{student['name']}' registered successfully at {student['campus']}.",
            "student": student
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/bulk-upload-students")
def bulk_upload_students_endpoint(req: BulkStudentUploadRequest):
    """
    Bulk import multiple students directly into database.
    """
    if not req.students:
        raise HTTPException(status_code=400, detail="No student records provided.")
    try:
        students_data = [s.dict() for s in req.students]
        result = db.bulk_add_students(students_data)
        
        return {
            "success": True,
            "message": f"Successfully registered/updated {result['successful_records']} of {result['total_processed']} students.",
            "details": result
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Database import error: {str(e)}")


@protected_router.delete("/student/{enrollment_id}")
def delete_student_endpoint(enrollment_id: str):
    """
    Delete a specific student by enrollment ID.
    """
    deleted = db.delete_student(enrollment_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Student not found.")
    return {
        "success": True,
        "message": f"Student '{enrollment_id}' deleted successfully."
    }


@protected_router.post("/clear-students")
def clear_students_endpoint(campus: Optional[str] = Query(None, description="Optional campus filter")):
    """
    Delete all students (or students of a specific campus).
    """
    count = db.clear_all_students(campus=campus)
    target = campus if campus else "all campuses"
    return {
        "success": True,
        "message": f"Successfully deleted {count} student records from {target}.",
        "deleted_count": count
    }


@protected_router.get("/cloudinary-config")
def get_cloudinary_status():
    """
    Check if Cloudinary integration is configured with credentials.
    """
    config = get_cloudinary_config()
    return {
        "success": True,
        "configured": is_cloudinary_configured(),
        "cloud_name": config.get("cloud_name"),
        "has_preset": bool(config.get("upload_preset")),
        "upload_preset": config.get("upload_preset")
    }


@protected_router.post("/upload-candidate-image")
async def upload_candidate_image_endpoint(file: UploadFile = File(...)):
    """
    Upload a candidate photo to Cloudinary (or fallback to local uploads).
    """
    try:
        contents = await file.read()
        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Image file exceeds maximum 10MB limit.")
        res = upload_image_to_cloudinary(
            file_bytes=contents,
            filename=file.filename or "candidate.jpg",
            content_type=file.content_type or "image/jpeg"
        )
        return res
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Image upload failed: {str(e)}")


@protected_router.post("/add-candidate")
def add_candidate_endpoint(req: AddCandidateRequest):
    """
    Assign a registered student as a candidate for an election club within their campus.
    """
    if not req.student_id or not req.club_id:
        raise HTTPException(status_code=400, detail="Student ID and Club ID are required.")

    try:
        candidate = db.add_candidate(
            student_id=req.student_id,
            club_id=req.club_id,
            position=req.position or "President",
            image_url=req.image_url,
            manifesto=req.manifesto
        )
        return {
            "success": True,
            "message": f"Candidate '{candidate['student_name']}' registered successfully as {candidate.get('position', 'President')} for '{candidate['club_name']}'.",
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


@protected_router.put("/update-candidate/{candidate_id}")
def update_candidate_endpoint(candidate_id: str, req: UpdateCandidateRequest):
    """
    Update candidate office position, Cloudinary photo URL, or manifesto statement.
    """
    try:
        candidate = db.update_candidate(
            candidate_id=candidate_id,
            position=req.position,
            image_url=req.image_url,
            manifesto=req.manifesto
        )
        if not candidate:
            raise HTTPException(status_code=404, detail="Candidate not found.")
        return {
            "success": True,
            "message": f"Candidate '{candidate['student_name']}' updated successfully.",
            "candidate": candidate
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.delete("/delete-candidate/{candidate_id}")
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


router.include_router(protected_router)

