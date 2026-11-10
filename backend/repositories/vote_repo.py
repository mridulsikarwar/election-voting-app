import uuid
import time
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any
from core.database import get_db
from core.voting_gate import (
    is_student_campus_stopped,
    register_student_campus,
    should_allow_queued_vote,
    sync_campus_voting_state,
)
from repositories.student_repo import get_student_by_email_or_id
from repositories.campus_repo import get_campus_by_id
from repositories.club_repo import get_club_by_id
from repositories.candidate_repo import get_candidate_by_id


def _to_utc_iso(val: Any) -> Optional[str]:
    """
    Normalize DB timestamp (naive UTC datetime or 'YYYY-MM-DD HH:MM:SS' string) to ISO-8601 UTC ('...Z').
    """
    if val is None:
        return None
    if isinstance(val, datetime):
        dt = val if val.tzinfo else val.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    s = str(val).strip()
    if not s:
        return None
    if s.endswith("Z") or "+" in s[10:] or "-" in s[10:]:
        return s
    return s.replace(" ", "T") + "Z"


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
    Atomically cast multiple club selections in one seamless submission using a single pooled DB connection.
    Enforces pre-queue voting gate:
      - Requests received AFTER Admin clicks Stop are rejected immediately before entering the DB queue.
      - Requests already received & queued BEFORE Admin clicked Stop finish draining and are counted.
    """
    request_received_at = time.monotonic()

    if not vote_selections or len(vote_selections) == 0:
        raise ValueError("NO_VOTES: No club candidate selections were provided.")

    ident_clean = student_identifier.strip()
    stopped_campus = is_student_campus_stopped(ident_clean)
    if stopped_campus:
        raise ValueError(f"VOTING_STOPPED: Voting is currently stopped for '{stopped_campus}'. Please contact the election administrator to start voting.")

    now_utc = datetime.now(timezone.utc)
    now_db = now_utc.strftime("%Y-%m-%d %H:%M:%S")
    now_iso = now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")

    # Pre-check payload structure before opening DB transaction
    candidate_ids = []
    club_ids = []
    for item in vote_selections:
        cid = item.get("club_id")
        cand_id = item.get("candidate_id")
        if not cid or not cand_id:
            raise ValueError("INVALID_PAYLOAD: Each vote must specify both club_id and candidate_id.")
        candidate_ids.append(cand_id)
        club_ids.append(cid)

    unique_cand_ids = list(dict.fromkeys(candidate_ids))
    unique_club_ids = list(dict.fromkeys(club_ids))
    cand_placeholders = ", ".join(["?"] * len(unique_cand_ids))
    club_placeholders = ", ".join(["?"] * len(unique_club_ids))

    ballot_details = []
    student_enrollment = ""
    student_name = ""
    student_email = ""
    student_campus = ""

    with get_db() as conn:
        # 1. Fetch student (1 query)
        student_row = conn.execute(
            "SELECT * FROM students WHERE LOWER(email) = LOWER(?) OR LOWER(enrollment_id) = LOWER(?)",
            (ident_clean, ident_clean)
        ).fetchone()
        if not student_row:
            raise ValueError(f"STUDENT_NOT_FOUND: Student '{student_identifier}' is not registered in the system.")
        student = dict(student_row)
        student_enrollment = student["enrollment_id"]
        student_name = student["name"]
        student_email = student["email"]
        student_campus = student["campus"].strip()

        # 2. Fetch campus voting status (1 query)
        campus_row = conn.execute(
            "SELECT id, name, is_voting_active FROM campuses WHERE id = ? OR LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?)",
            (student_campus, student_campus, student_campus)
        ).fetchone()
        campus_info = dict(campus_row) if campus_row else None
        register_student_campus(student_email, student_campus)
        register_student_campus(student_enrollment, student_campus)

        db_is_active = bool(campus_info and campus_info.get("is_voting_active", 1) == 1)
        sync_campus_voting_state(student_campus, db_is_active)
        if not campus_info or not should_allow_queued_vote(student_campus, db_is_active, request_received_at):
            raise ValueError(f"VOTING_STOPPED: Voting is currently stopped for '{student_campus}'. Please contact the election administrator to start voting.")

        # 3. Batch-fetch all selected candidates and clubs (2 queries instead of 2*N)
        cand_rows = conn.execute(f"""
            SELECT c.id, c.club_id, COALESCE(c.position, 'President') AS position, s.name AS student_name
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
            WHERE c.id IN ({cand_placeholders})
        """, unique_cand_ids).fetchall()
        cands_by_id = {r["id"]: dict(r) for r in cand_rows}

        club_rows = conn.execute(f"""
            SELECT id, name, campus FROM clubs WHERE id IN ({club_placeholders})
        """, unique_club_ids).fetchall()
        clubs_by_id = {r["id"]: dict(r) for r in club_rows}

        # 4. Batch-fetch student's existing votes (1 query instead of N)
        existing_rows = conn.execute(
            "SELECT club_id, COALESCE(position, 'President') AS position FROM votes WHERE LOWER(student_id) = LOWER(?)",
            (student_enrollment.strip(),)
        ).fetchall()
        already_voted = {(r["club_id"], r["position"].strip().lower()) for r in existing_rows}

        # 5. Validate all selections in memory
        validated_votes = []
        seen_club_positions = set()

        for item in vote_selections:
            club_id = item.get("club_id")
            candidate_id = item.get("candidate_id")

            candidate = cands_by_id.get(candidate_id)
            if not candidate:
                raise ValueError(f"CANDIDATE_NOT_FOUND: Candidate '{candidate_id}' does not exist.")

            position = item.get("position") or candidate.get("position", "President")
            selection_key = (club_id, position)
            if selection_key in seen_club_positions:
                raise ValueError(f"DUPLICATE_SELECTION: Multiple candidate selections submitted for {position} in club '{club_id}'.")
            seen_club_positions.add(selection_key)

            club = clubs_by_id.get(club_id)
            if not club:
                raise ValueError(f"CLUB_NOT_FOUND: Club '{club_id}' does not exist.")

            if club["campus"].strip().lower() != student_campus.lower():
                raise ValueError(
                    f"CAMPUS_ACCESS_DENIED: Student '{student_name}' belongs to '{student_campus}', "
                    f"but club '{club['name']}' is restricted to '{club['campus']}'."
                )

            if candidate["club_id"] != club_id:
                raise ValueError(f"CANDIDATE_MISMATCH: Candidate '{candidate['student_name']}' does not belong to club '{club['name']}'.")

            if (club_id, position.strip().lower()) in already_voted:
                raise ValueError(f"DUPLICATE_VOTE: You have already cast a ballot for {position} in '{club['name']}'.")

            validated_votes.append({
                "club_id": club_id,
                "club_name": club["name"],
                "candidate_id": candidate_id,
                "position": position
            })

        # 6. Atomic Secret-Ballot Transaction (batched INSERT + batched UPDATE)
        vote_rows_to_insert = []
        cand_ids_to_increment = []
        ts_ms = int(datetime.now().timestamp() * 1000)

        for v in validated_votes:
            vote_id = f"VOTE-{ts_ms}-{uuid.uuid4().hex[:6].upper()}"
            vote_rows_to_insert.append((vote_id, student_enrollment, v["club_id"], v["position"], now_db))
            cand_ids_to_increment.append(v["candidate_id"])
            ballot_details.append({
                "vote_id": vote_id,
                "student_id": student_enrollment,
                "student_name": student_name,
                "student_email": student_email,
                "student_campus": student_campus,
                "club_id": v["club_id"],
                "club_name": v["club_name"],
                "position": v["position"],
                "timestamp": now_iso
            })

        try:
            conn.executemany("""
                INSERT INTO votes (id, student_id, club_id, position, created_at)
                VALUES (?, ?, ?, ?, ?)
            """, vote_rows_to_insert)
        except Exception as insert_err:
            err_lower = str(insert_err).lower()
            if "unique" in err_lower or "duplicate" in err_lower:
                raise ValueError("DUPLICATE_VOTE: You have already cast a ballot for one or more selected offices.")
            raise

        unique_inc_ids = sorted(set(cand_ids_to_increment))
        inc_placeholders = ", ".join(["?"] * len(unique_inc_ids))
        conn.execute(f"""
            UPDATE candidates
            SET votes_count = votes_count + 1
            WHERE id IN ({inc_placeholders})
        """, unique_inc_ids)

        conn.commit()

    master_receipt_id = f"BATCH-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:4].upper()}"

    return {
        "master_receipt_id": master_receipt_id,
        "student_id": student_enrollment,
        "student_name": student_name,
        "student_email": student_email,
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
    Reset participation records for a specific voter (student) so they can vote again.
    Preserves strict ballot secrecy (candidate choices are never linked to voters).
    """
    student = get_student_by_email_or_id(student_identifier)
    enrollment_id = student["enrollment_id"] if student else student_identifier.strip()

    with get_db() as conn:
        query = "SELECT id, student_id, club_id FROM votes WHERE LOWER(student_id) = LOWER(?)"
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

        for vote in votes_to_reset:
            conn.execute("DELETE FROM votes WHERE id = ?", (vote["id"],))

        conn.commit()

        voter_display = f"{student['name']} ({enrollment_id})" if student else enrollment_id
        return {
            "success": True,
            "student_id": enrollment_id,
            "student_name": student["name"] if student else None,
            "deleted_count": len(votes_to_reset),
            "message": f"Successfully reset {len(votes_to_reset)} participation record(s) for voter '{voter_display}'. The voter is now eligible to vote again."
        }


def reset_vote_by_id(vote_id: str) -> Dict[str, Any]:
    """
    Reset a single voter participation record by its receipt ID so the voter can re-vote in that club/office.
    Preserves strict ballot secrecy (candidate choices are never linked to voters).
    """
    with get_db() as conn:
        vote = conn.execute("SELECT id, student_id, club_id, position FROM votes WHERE id = ?", (vote_id.strip(),)).fetchone()
        if not vote:
            return {"success": False, "message": f"Vote receipt '{vote_id}' not found."}

        conn.execute("DELETE FROM votes WHERE id = ?", (vote_id.strip(),))
        conn.commit()

        return {
            "success": True,
            "vote_id": vote_id,
            "student_id": vote["student_id"],
            "club_id": vote["club_id"],
            "message": f"Turnout receipt '{vote_id}' has been reset. Voter can vote again for this office."
        }


def reset_election_votes(campus: Optional[str] = None) -> Dict[str, Any]:
    """
    Atomically clear all votes (participation records) and reset all candidate vote counts to 0,
    optionally scoped to a single campus.
    """
    clean_campus = campus.strip() if campus and campus.strip() and campus.strip().lower() != "all" else None

    with get_db() as conn:
        if clean_campus:
            votes_cursor = conn.execute("""
                DELETE FROM votes
                WHERE club_id IN (SELECT id FROM clubs WHERE LOWER(campus) = LOWER(?))
            """, (clean_campus,))
            cands_cursor = conn.execute("""
                UPDATE candidates
                SET votes_count = 0
                WHERE club_id IN (SELECT id FROM clubs WHERE LOWER(campus) = LOWER(?))
            """, (clean_campus,))
            scope_label = f"campus '{clean_campus}'"
        else:
            votes_cursor = conn.execute("DELETE FROM votes")
            cands_cursor = conn.execute("UPDATE candidates SET votes_count = 0")
            scope_label = "all campuses"

        conn.commit()
        return {
            "success": True,
            "campus_filter": clean_campus,
            "deleted_votes": votes_cursor.rowcount,
            "reset_candidates": cands_cursor.rowcount,
            "message": f"Reset complete for {scope_label}: cleared {votes_cursor.rowcount} vote record(s) and set {cands_cursor.rowcount} candidate vote count(s) to 0."
        }


def _fetch_anonymized_turnout(campus: Optional[str] = None, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch anonymized voter participation records (never exposes candidate choices).
    """
    with get_db() as conn:
        params = []
        where_clauses = []
        if min_age_seconds > 0:
            cutoff = (datetime.now(timezone.utc) - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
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
                COALESCE(v.position, 'President') AS position,
                v.created_at AS voted_at
            FROM votes v
            LEFT JOIN students s ON LOWER(TRIM(v.student_id)) = LOWER(TRIM(s.enrollment_id))
            JOIN clubs cl ON v.club_id = cl.id
        """
        if where_clauses:
            query += " WHERE " + " AND ".join(where_clauses)
        query += " ORDER BY v.created_at DESC"
        rows = conn.execute(query, params).fetchall()
        results = []
        for row in rows:
            item = dict(row)
            item["voted_at"] = _to_utc_iso(item.get("voted_at"))
            results.append(item)
        return results


def get_all_votes_with_details(campus: Optional[str] = None, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch anonymized participation audit logs with voter and club details (no candidate choice).
    """
    return _fetch_anonymized_turnout(campus=campus, min_age_seconds=min_age_seconds)


def get_voters_turnout_records(campus: Optional[str] = None, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch anonymized voter participation records (no candidate choice).
    """
    return _fetch_anonymized_turnout(campus=campus, min_age_seconds=min_age_seconds)


def get_total_votes_count(campus: Optional[str] = None, min_age_seconds: int = 0) -> int:
    """
    Fetch total votes count, optionally filtered by campus and min_age_seconds.
    """
    with get_db() as conn:
        params = []
        where_clauses = []
        if min_age_seconds > 0:
            cutoff = (datetime.now(timezone.utc) - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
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
