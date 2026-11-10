from typing import Optional, Dict, Any
from collections import defaultdict
from repositories import (
    get_campus_by_id,
    get_clubs,
    get_all_candidates,
)
from core.database import get_db


def build_student_ballot_payload(student: Dict[str, Any], extra_profile: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """
    Assembles campus-specific clubs, candidates, and real-time voting status for a student.
    Strictly filters out other campuses' data.
    Optimized to run in single batch.
    """
    student_campus = student["campus"]
    campus_info = get_campus_by_id(student_campus)
    
    # Strictly fetch clubs belonging to this student's campus
    campus_clubs = get_clubs(active_only=True, campus=student_campus)
    
    # Fetch all voted positions for this student in ONE query
    with get_db() as conn:
        voted_rows = conn.execute(
            "SELECT club_id, COALESCE(position, 'President') AS position FROM votes WHERE LOWER(student_id) = LOWER(?)",
            (student["enrollment_id"].strip(),)
        ).fetchall()
        
    voted_positions_by_club = defaultdict(set)
    for r in voted_rows:
        voted_positions_by_club[r["club_id"]].add(r["position"])

    # Batch fetch all candidates for this campus (with 15s delay)
    all_candidates = get_all_candidates(campus=student_campus, min_age_seconds=15)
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
    
    clubs_ballot = []
    for club in campus_clubs:
        club_id = club["id"]
        voted_positions = list(voted_positions_by_club.get(club_id, set()))
        cands = candidates_by_club.get(club_id, [])
        
        pres_cands = [c for c in cands if c.get("position") == "President"]
        vp_cands = [c for c in cands if c.get("position") == "Vice President"]

        has_voted_president = "President" in voted_positions
        has_voted_vp = "Vice President" in voted_positions

        has_voted_all = (
            (has_voted_president or len(pres_cands) == 0) and
            (has_voted_vp or len(vp_cands) == 0) and
            len(cands) > 0
        )
        
        clubs_ballot.append({
            "id": club["id"],
            "name": club["name"],
            "campus": club["campus"],
            "description": club["description"],
            "has_voted": has_voted_all,
            "has_voted_president": has_voted_president,
            "has_voted_vice_president": has_voted_vp,
            "voted_positions": voted_positions,
            "votes_cast": sum(c["votes"] for c in cands),
            "candidates": cands,
            "president_candidates": pres_cands,
            "vice_president_candidates": vp_cands,
        })

    voted_club_ids = [c["id"] for c in clubs_ballot if c["has_voted"]]
    all_campus_voted = (len(campus_clubs) > 0 and all(c["has_voted"] for c in clubs_ballot))
    is_voting_active = bool(campus_info.get("is_voting_active", 1) == 1) if campus_info else False

    return {
        "success": True,
        "is_eligible": True,
        "is_voting_active": is_voting_active,
        "voting_status": "active" if is_voting_active else "stopped",
        "student": {
            "enrollment_id": student["enrollment_id"],
            "name": extra_profile.get("name") if extra_profile and extra_profile.get("name") else student["name"],
            "email": student["email"],
            "department": student["department"],
            "campus": student_campus,
            "campus_code": campus_info.get("code") if campus_info else "CAMPUS",
            "campus_location": campus_info.get("location") if campus_info else None,
            "picture": extra_profile.get("picture") if extra_profile else None
        },
        "campus": student_campus,
        "campus_clubs_count": len(campus_clubs),
        "voted_club_ids": voted_club_ids,
        "all_campus_voted": all_campus_voted,
        "ballot_clubs": clubs_ballot,
        "message": f"Welcome, {student['name']}! Restricted to {student_campus} ballot."
    }
