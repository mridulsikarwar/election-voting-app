from typing import Optional
from fastapi import APIRouter, HTTPException, status, Query, Depends
from models.admin_models import (
    GoogleAuthRequest,
    AddAdminAccountRequest,
    UpdateAdminAccountRequest,
    CreateAdminRequestTicket
)
from core.auth import create_session_token, require_superadmin
from services.google_auth_service import verify_google_id_token
import repositories as db

router = APIRouter(prefix="/api/superadmin", tags=["Superadmin"])
protected_router = APIRouter(dependencies=[Depends(require_superadmin)])


@router.post("/google-login")
def superadmin_google_login(req: GoogleAuthRequest):
    """
    Authenticate Superadmin via verified Google OAuth ID Token.
    Strictly requires an active admin account with role='superadmin'.
    """
    token_data = verify_google_id_token(req.id_token)
    email = (token_data.get("email") or "").strip().lower()

    admin = db.get_admin_by_email(email)
    if not admin or (admin.get("role") or "").strip().lower() != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Access Denied: Google account '{email}' is not authorized as a Superadmin.",
        )

    token = create_session_token(email=admin["email"], role="superadmin")
    return {
        "success": True,
        "message": f"Welcome, Superadmin {admin.get('full_name') or email}!",
        "token": token,
        "superadmin": {
            "id": admin["id"],
            "email": admin["email"],
            "full_name": admin.get("full_name") or email.split("@")[0].title(),
            "role": "superadmin",
        },
    }


# ============================================================================
# ADMIN ACCESS REQUEST TICKETS ENDPOINTS
# ============================================================================

@router.post("/requests/create")
def submit_admin_request(req: CreateAdminRequestTicket):
    """
    Public/Faculty endpoint to raise an Admin Access Request ticket.
    """
    if not req.email or not req.email.strip():
        raise HTTPException(status_code=400, detail="Google Email is required.")
    if not req.name or not req.name.strip():
        raise HTTPException(status_code=400, detail="Full Name is required.")

    try:
        ticket = db.create_admin_request(
            email=req.email,
            name=req.name,
            department=req.department,
            reason=req.reason
        )
        return {
            "success": True,
            "message": "Admin access request ticket submitted successfully. An administrator will review your application.",
            "ticket": ticket
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.get("/requests")
def list_admin_requests(status: Optional[str] = Query(None, description="Optional status filter ('pending', 'approved', 'rejected')")):
    """
    List all admin access request tickets for review.
    """
    try:
        tickets = db.get_all_admin_requests(status_filter=status)
        return {
            "success": True,
            "total": len(tickets),
            "tickets": tickets
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/requests/{ticket_id}/approve")
def approve_request(ticket_id: str):
    """
    Approve an access request: grants admin role and records approval.
    """
    try:
        ticket = db.approve_admin_request(ticket_id)
        if not ticket:
            raise HTTPException(status_code=404, detail="Request ticket not found.")
        return {
            "success": True,
            "message": f"Approved access for '{ticket['email']}'. Google login is now active for this admin.",
            "ticket": ticket
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/requests/{ticket_id}/reject")
def reject_request(ticket_id: str):
    """
    Reject an access request ticket.
    """
    try:
        ticket = db.reject_admin_request(ticket_id)
        if not ticket:
            raise HTTPException(status_code=404, detail="Request ticket not found.")
        return {
            "success": True,
            "message": f"Access request for '{ticket['email']}' has been rejected.",
            "ticket": ticket
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.delete("/requests/{ticket_id}")
def delete_request(ticket_id: str):
    """
    Delete an admin request ticket.
    """
    try:
        deleted = db.delete_admin_request(ticket_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Request ticket not found.")
        return {
            "success": True,
            "message": "Request ticket deleted successfully."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# ADMIN ACCOUNTS CRUD ENDPOINTS
# ============================================================================

@protected_router.get("/admins")
def list_admins():
    """
    List all authorized administrator Google accounts in SQLite.
    """
    try:
        admins = db.get_all_admins()
        return {
            "success": True,
            "total": len(admins),
            "admins": admins
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/admins")
def add_admin_account(req: AddAdminAccountRequest):
    """
    Register a new administrator Google email address directly.
    """
    if not req.email or not req.email.strip():
        raise HTTPException(status_code=400, detail="Google Email is required.")

    try:
        admin = db.add_admin(
            email=req.email,
            full_name=req.full_name,
            role=req.role
        )
        return {
            "success": True,
            "message": f"Administrator '{admin['email']}' registered successfully.",
            "admin": admin
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.put("/admins/{admin_id}")
def update_admin_account(admin_id: str, req: UpdateAdminAccountRequest):
    """
    Update administrator details or active status.
    """
    try:
        updated = db.update_admin(
            admin_id=admin_id,
            email=req.email,
            full_name=req.full_name,
            role=req.role,
            is_active=req.is_active
        )
        if not updated:
            raise HTTPException(status_code=404, detail="Admin account not found.")
        return {
            "success": True,
            "message": f"Administrator '{updated['email']}' updated successfully.",
            "admin": updated
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.delete("/admins/{admin_id}")
def delete_admin_account(admin_id: str):
    """
    Remove an administrator account.
    """
    try:
        deleted = db.delete_admin(admin_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Admin account not found.")
        return {
            "success": True,
            "message": "Administrator account removed successfully."
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# VOTER VOTE MANAGEMENT & RESET ENDPOINTS (REFLECTED IN CANDIDATE VOTE BANK)
# ============================================================================

@protected_router.get("/voter-turnouts")
def list_voter_turnouts(campus: Optional[str] = Query(None, description="Optional campus filter")):
    """
    List anonymized voter participation records (never exposes which candidate a voter chose).
    """
    try:
        turnouts = db.get_voters_turnout_records(campus=campus, min_age_seconds=0)
        return {
            "success": True,
            "total": len(turnouts),
            "turnouts": turnouts
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/voters/{student_id}/reset-votes")
def reset_voter_votes_endpoint(
    student_id: str,
    club_id: Optional[str] = Query(None, description="Optional club ID filter")
):
    """
    Reset/revoke voter participation records (or for a specific club) so the voter can re-vote,
    preserving strict ballot secrecy.
    """
    try:
        result = db.reset_voter_votes(student_identifier=student_id, club_id=club_id)
        if not result.get("success"):
            raise HTTPException(status_code=404, detail=result.get("message", "No votes found for student."))
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/votes/{vote_id}/reset")
def reset_single_vote_endpoint(vote_id: str):
    """
    Reset a specific voter participation record by receipt ID so the voter can re-vote.
    """
    try:
        result = db.reset_vote_by_id(vote_id)
        if not result.get("success"):
            raise HTTPException(status_code=404, detail=result.get("message", "Vote not found."))
        return result
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/reset-election")
def reset_election_endpoint(campus: Optional[str] = Query(None, description="Optional campus name to scope the reset")):
    """
    Reset all voter participation records and set all candidate vote counts back to 0
    (optionally scoped to a specific campus).
    """
    try:
        return db.reset_election_votes(campus=campus)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# CANDIDATE LISTING & CAMPUS VOTING ENDPOINTS
# ============================================================================

@protected_router.get("/candidates")
def list_candidates(campus: Optional[str] = Query(None, description="Optional campus filter")):
    """
    List all election candidates across clubs with their live vote counts (with 15s delay).
    """
    try:
        candidates = db.get_all_candidates(campus=campus, min_age_seconds=0)
        return {
            "success": True,
            "total": len(candidates),
            "candidates": candidates
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.get("/campuses")
def list_campuses_superadmin(active_only: bool = False):
    """
    List all university campuses with voting statuses.
    """
    try:
        campuses = db.get_campuses(active_only=active_only)
        return {
            "success": True,
            "total": len(campuses),
            "campuses": campuses
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@protected_router.post("/campuses/{campus_id}/toggle-voting")
def toggle_campus_voting_superadmin(campus_id: str, is_voting_active: Optional[int] = Query(None, description="1 to start voting, 0 to stop voting, or omit to toggle")):
    """
    Start or stop voting independently for a specific campus from Superadmin console.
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


router.include_router(protected_router)
