import uuid
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from core.database import get_db
from repositories.student_repo import get_student_by_email_or_id
from repositories.campus_repo import get_campus_by_id
from repositories.club_repo import get_club_by_id
from repositories.candidate_repo import get_candidate_by_id


def has_student_voted_in_club(student_id: str, club_id: str, position: Optional[str] = None) -> bool:
    """
    Check if student has already voted in a particular club election, optionally for a specific position (President / Vice President).
    """
    with get_db() as conn:
        if position:
            row = conn.execute("""
                SELECT 1 FROM votes
                WHERE LOWER(student_id) = LOWER(?) AND club_id = ? AND LOWER(COALESCE(position, 'President')) = LOWER(?)
            """, (student_id.strip(), club_id.strip(), position.strip())).fetchone()
        else:
            row = conn.execute("""
                SELECT 1 FROM votes
                WHERE LOWER(student_id) = LOWER(?) AND club_id = ?
            """, (student_id.strip(), club_id.strip())).fetchone()
        return bool(row)


def cast_multi_votes(student_identifier: str, vote_selections: List[Dict[str, str]]) -> Dict[str, Any]:
    """
    Atomically cast multiple club selections in one seamless submission.
    Validates:
      1. Student exists and identifies their registered campus.
      2. Campus voting status is ACTIVE (started) - prevents voting if campus voting is stopped.
      3. Every selected club and candidate belongs to the student's registered campus.
      4. Student has not already voted for the same position in any of the selected clubs.
      5. Single atomic transaction increments candidate counters and records anonymized participation audit logs.
    """
    student = get_student_by_email_or_id(student_identifier)
    if not student:
        raise ValueError(f"STUDENT_NOT_FOUND: Student '{student_identifier}' is not registered in the system.")

    if not vote_selections or len(vote_selections) == 0:
        raise ValueError("NO_VOTES: No club candidate selections were provided.")

    student_campus = student["campus"].strip()
    
    # Check campus voting status (Start/Stop Voting per campus)
    campus_info = get_campus_by_id(student_campus)
    if not campus_info or campus_info.get("is_voting_active", 1) == 0:
        raise ValueError(f"VOTING_STOPPED: Voting is currently stopped for '{student_campus}'. Please contact the election administrator to start voting.")

    student_enrollment = student["enrollment_id"]
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Step 1: Pre-validation of all selections
    validated_votes = []
    seen_club_positions = set()

    for item in vote_selections:
        club_id = item.get("club_id")
        candidate_id = item.get("candidate_id")

        if not club_id or not candidate_id:
            raise ValueError("INVALID_PAYLOAD: Each vote must specify both club_id and candidate_id.")

        candidate = get_candidate_by_id(candidate_id)
        if not candidate:
            raise ValueError(f"CANDIDATE_NOT_FOUND: Candidate '{candidate_id}' does not exist.")

        position = item.get("position") or candidate.get("position", "President")

        selection_key = (club_id, position)
        if selection_key in seen_club_positions:
            raise ValueError(f"DUPLICATE_SELECTION: Multiple candidate selections submitted for {position} in club '{club_id}'.")
        seen_club_positions.add(selection_key)

        club = get_club_by_id(club_id)
        if not club:
            raise ValueError(f"CLUB_NOT_FOUND: Club '{club_id}' does not exist.")

        # STRICT CAMPUS ACCESS CHECK
        if club["campus"].strip().lower() != student_campus.lower():
            raise ValueError(
                f"CAMPUS_ACCESS_DENIED: Student '{student['name']}' belongs to '{student_campus}', "
                f"but club '{club['name']}' is restricted to '{club['campus']}'."
            )

        if candidate["club_id"] != club_id:
            raise ValueError(f"CANDIDATE_MISMATCH: Candidate '{candidate['student_name']}' does not belong to club '{club['name']}'.")

        # Duplicate Vote check for this specific position in this club
        if has_student_voted_in_club(student_enrollment, club_id, position=position):
            raise ValueError(f"DUPLICATE_VOTE: You have already cast a ballot for {position} in '{club['name']}'.")

        validated_votes.append({
            "club_id": club_id,
            "club_name": club["name"],
            "candidate_id": candidate_id,
            "candidate_name": candidate["student_name"],
            "candidate_department": candidate["student_department"],
            "position": position
        })

    # Step 2: Atomic SQLite Transaction
    # Ballot Secrecy: candidate_id is stored in SQLite for vote bank synchronization & reversals,
    # but is strictly omitted from audit log endpoints and audit views.
    receipt_codes = []
    ballot_details = []

    with get_db() as conn:
        for v in validated_votes:
            vote_id = f"VOTE-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:6].upper()}"
            conn.execute("""
                INSERT INTO votes (id, student_id, club_id, candidate_id, position, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
            """, (vote_id, student_enrollment, v["club_id"], v["candidate_id"], v["position"], now_iso))

            conn.execute("""
                UPDATE candidates
                SET votes_count = votes_count + 1
                WHERE id = ?
            """, (v["candidate_id"],))

            receipt_codes.append(vote_id)
            ballot_details.append({
                "vote_id": vote_id,
                "student_id": student_enrollment,
                "student_name": student["name"],
                "student_email": student["email"],
                "student_campus": student_campus,
                "club_id": v["club_id"],
                "club_name": v["club_name"],
                "candidate_id": v["candidate_id"],
                "candidate_name": v["candidate_name"],
                "candidate_department": v["candidate_department"],
                "position": v["position"],
                "timestamp": now_iso
            })

        conn.commit()

    master_receipt_id = f"BATCH-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:4].upper()}"

    return {
        "master_receipt_id": master_receipt_id,
        "student_id": student_enrollment,
        "student_name": student["name"],
        "student_email": student["email"],
        "student_campus": student_campus,
        "total_clubs_voted": len(ballot_details),
        "timestamp": now_iso,
        "ballots": ballot_details
    }


def cast_vote(student_id: str, candidate_id: str) -> Dict[str, Any]:
    """
    Single-club vote helper (delegates to multi-vote flow for strict campus validation).
    """
    candidate = get_candidate_by_id(candidate_id)
    if not candidate:
        raise ValueError(f"CANDIDATE_NOT_FOUND: Candidate '{candidate_id}' does not exist.")
    
    multi_res = cast_multi_votes(
        student_identifier=student_id,
        vote_selections=[{"club_id": candidate["club_id"], "candidate_id": candidate_id, "position": candidate.get("position", "President")}]
    )
    return multi_res["ballots"][0]


def reset_voter_votes(student_identifier: str, club_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Reset and revoke votes cast by a specific voter (student).
    1. Finds all votes cast by the voter (optionally filtered by club).
    2. Decrements the candidate's vote count in the candidate vote bank for each vote.
    3. Deletes the vote records from the votes table so the voter can vote again.
    """
    student = get_student_by_email_or_id(student_identifier)
    enrollment_id = student["enrollment_id"] if student else student_identifier.strip()

    with get_db() as conn:
        query = "SELECT id, student_id, club_id, candidate_id FROM votes WHERE LOWER(student_id) = LOWER(?)"
        params = [enrollment_id]
        if club_id:
            query += " AND club_id = ?"
            params.append(club_id.strip())

        votes_to_reset = conn.execute(query, params).fetchall()
        if not votes_to_reset:
            return {
                "success": False,
                "deleted_count": 0,
                "message": f"No active votes found for student '{enrollment_id}'."
            }

        decremented_candidates = []
        for vote in votes_to_reset:
            cand_id = vote["candidate_id"]
            if cand_id:
                conn.execute("""
                    UPDATE candidates
                    SET votes_count = MAX(0, votes_count - 1)
                    WHERE id = ?
                """, (cand_id,))
                decremented_candidates.append(cand_id)

            conn.execute("DELETE FROM votes WHERE id = ?", (vote["id"],))

        conn.commit()

        voter_display = f"{student['name']} ({enrollment_id})" if student else enrollment_id
        return {
            "success": True,
            "student_id": enrollment_id,
            "student_name": student["name"] if student else None,
            "deleted_count": len(votes_to_reset),
            "decremented_candidates_count": len(decremented_candidates),
            "message": f"Successfully reset {len(votes_to_reset)} vote(s) for voter '{voter_display}'. Candidate vote banks have been deducted and the voter is now eligible to vote again."
        }


def reset_vote_by_id(vote_id: str) -> Dict[str, Any]:
    """
    Reset a single vote ballot by its unique receipt code.
    Decrements the candidate vote count in the candidate vote bank and removes the vote.
    """
    with get_db() as conn:
        vote = conn.execute("SELECT * FROM votes WHERE id = ?", (vote_id.strip(),)).fetchone()
        if not vote:
            return {"success": False, "message": f"Vote receipt '{vote_id}' not found."}

        cand_id = vote["candidate_id"]
        if cand_id:
            conn.execute("""
                UPDATE candidates
                SET votes_count = MAX(0, votes_count - 1)
                WHERE id = ?
            """, (cand_id,))

        conn.execute("DELETE FROM votes WHERE id = ?", (vote_id.strip(),))
        conn.commit()

        return {
            "success": True,
            "vote_id": vote_id,
            "student_id": vote["student_id"],
            "club_id": vote["club_id"],
            "message": f"Vote receipt '{vote_id}' has been reset and candidate vote bank updated. Voter can vote again in this club."
        }


def get_all_votes_with_details(campus: Optional[str] = None, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch comprehensive audit logs with voter, candidate and club details.
    Supports optional min_age_seconds delay for public/superadmin portals.
    """
    with get_db() as conn:
        params = []
        where_clauses = []
        if min_age_seconds > 0:
            cutoff = (datetime.now() - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
            where_clauses.append("v.created_at <= ?")
            params.append(cutoff)

        if campus:
            where_clauses.append("(LOWER(cl.campus) = LOWER(?) OR LOWER(s.campus) = LOWER(?))")
            params.extend([campus.strip(), campus.strip()])

        query = """
            SELECT 
                v.id AS vote_id,
                v.student_id,
                COALESCE(s.name, v.student_id) AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                COALESCE(s.campus, cl.campus) AS student_campus,
                v.club_id,
                cl.name AS club_name,
                cl.campus AS club_campus,
                v.candidate_id,
                COALESCE(cand_s.name, cand_s2.name, v.candidate_id) AS candidate_name,
                COALESCE(cand_s.department, '') AS candidate_department,
                COALESCE(v.position, c.position, 'President') AS position,
                v.created_at AS voted_at
            FROM votes v
            LEFT JOIN students s ON LOWER(TRIM(v.student_id)) = LOWER(TRIM(s.enrollment_id))
            JOIN clubs cl ON v.club_id = cl.id
            LEFT JOIN candidates c ON (v.candidate_id = c.id OR LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(c.student_id)))
            LEFT JOIN students cand_s ON LOWER(TRIM(c.student_id)) = LOWER(TRIM(cand_s.enrollment_id))
            LEFT JOIN students cand_s2 ON LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(cand_s2.enrollment_id))
        """
        if where_clauses:
            query += " WHERE " + " AND ".join(where_clauses)
        query += " ORDER BY v.created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]


def get_voters_turnout_records(campus: Optional[str] = None, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch distinct voters who have cast ballots with their participation summary,
    including voter details and candidate voted for.
    Supports optional min_age_seconds delay for public/superadmin portals.
    """
    with get_db() as conn:
        params = []
        where_clauses = []
        if min_age_seconds > 0:
            cutoff = (datetime.now() - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
            where_clauses.append("v.created_at <= ?")
            params.append(cutoff)

        if campus:
            where_clauses.append("(LOWER(cl.campus) = LOWER(?) OR LOWER(s.campus) = LOWER(?))")
            params.extend([campus.strip(), campus.strip()])

        query = """
            SELECT 
                v.id AS vote_id,
                v.student_id,
                COALESCE(s.name, v.student_id) AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                COALESCE(s.campus, cl.campus) AS student_campus,
                v.club_id,
                cl.name AS club_name,
                cl.campus AS club_campus,
                v.candidate_id,
                COALESCE(cand_s.name, cand_s2.name, v.candidate_id) AS candidate_name,
                COALESCE(cand_s.department, '') AS candidate_department,
                COALESCE(v.position, c.position, 'President') AS position,
                v.created_at AS voted_at
            FROM votes v
            LEFT JOIN students s ON LOWER(TRIM(v.student_id)) = LOWER(TRIM(s.enrollment_id))
            JOIN clubs cl ON v.club_id = cl.id
            LEFT JOIN candidates c ON (v.candidate_id = c.id OR LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(c.student_id)))
            LEFT JOIN students cand_s ON LOWER(TRIM(c.student_id)) = LOWER(TRIM(cand_s.enrollment_id))
            LEFT JOIN students cand_s2 ON LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(cand_s2.enrollment_id))
        """
        if where_clauses:
            query += " WHERE " + " AND ".join(where_clauses)
        query += " ORDER BY v.created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]


def get_total_votes_count(campus: Optional[str] = None, min_age_seconds: int = 0) -> int:
    """
    Fetch total votes count, optionally filtered by campus and min_age_seconds.
    """
    with get_db() as conn:
        params = []
        where_clauses = []
        if min_age_seconds > 0:
            cutoff = (datetime.now() - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
            where_clauses.append("v.created_at <= ?")
            params.append(cutoff)

        if campus:
            where_clauses.append("LOWER(cl.campus) = LOWER(?)")
            params.append(campus.strip())

        query = "SELECT COUNT(*) AS count FROM votes v"
        if campus:
            query += " JOIN clubs cl ON v.club_id = cl.id"
        if where_clauses:
            query += " WHERE " + " AND ".join(where_clauses)

        row = conn.execute(query, params).fetchone()
        return row["count"] if row else 0
