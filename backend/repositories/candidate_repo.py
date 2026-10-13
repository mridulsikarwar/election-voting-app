from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from core.database import get_db
from repositories.student_repo import get_student_by_id
from repositories.club_repo import get_club_by_id


def get_candidates_by_club(club_id: str, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch all candidates running in a specific club election with candidate student details.
    Vote count is dynamically computed from the votes audit records to ensure 100% integrity.
    Supports optional min_age_seconds delay for public/superadmin portals.
    """
    with get_db() as conn:
        if min_age_seconds > 0:
            cutoff = (datetime.now() - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
            vote_subquery = "SELECT COUNT(*) FROM votes v WHERE (v.candidate_id = c.id OR LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(c.student_id))) AND v.created_at <= ?"
            params = [cutoff, club_id]
        else:
            vote_subquery = "SELECT COUNT(*) FROM votes v WHERE (v.candidate_id = c.id OR LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(c.student_id)))"
            params = [club_id]

        rows = conn.execute(f"""
            SELECT 
                c.id,
                c.student_id,
                s.name AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                s.campus AS student_campus,
                c.club_id,
                cl.name AS club_name,
                cl.campus AS club_campus,
                COALESCE(c.position, 'President') AS position,
                COALESCE(({vote_subquery}), 0) AS votes_count,
                COALESCE(c.image_url, '') AS image_url,
                COALESCE(c.manifesto, '') AS manifesto,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
            WHERE c.club_id = ?
            ORDER BY c.position ASC, votes_count DESC, s.name ASC
        """, params).fetchall()
        return [dict(row) for row in rows]


def get_candidate_by_id(candidate_id: str, min_age_seconds: int = 0) -> Optional[Dict[str, Any]]:
    """
    Fetch a single candidate with detailed information.
    """
    with get_db() as conn:
        if min_age_seconds > 0:
            cutoff = (datetime.now() - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
            vote_subquery = "SELECT COUNT(*) FROM votes v WHERE v.candidate_id = c.id AND v.created_at <= ?"
            params = [cutoff, candidate_id]
        else:
            vote_subquery = "SELECT COUNT(*) FROM votes v WHERE v.candidate_id = c.id"
            params = [candidate_id]

        row = conn.execute(f"""
            SELECT 
                c.id,
                c.student_id,
                s.name AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                s.campus AS student_campus,
                c.club_id,
                cl.name AS club_name,
                cl.campus AS club_campus,
                COALESCE(c.position, 'President') AS position,
                COALESCE(({vote_subquery}), 0) AS votes_count,
                COALESCE(c.image_url, '') AS image_url,
                COALESCE(c.manifesto, '') AS manifesto,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
            WHERE c.id = ?
        """, params).fetchone()
        return dict(row) if row else None


def add_candidate(
    student_id: str, 
    club_id: str, 
    position: str = "President", 
    candidate_id: Optional[str] = None,
    image_url: Optional[str] = None,
    manifesto: Optional[str] = None
) -> Dict[str, Any]:
    """
    Assign a registered student as a candidate in a club, verifying campus integrity.
    Supports differentiating between 'President' and 'Vice President', with image URL and manifesto.
    """
    student = get_student_by_id(student_id)
    if not student:
        raise ValueError(f"Student with ID '{student_id}' does not exist in student registry.")
    
    club = get_club_by_id(club_id)
    if not club:
        raise ValueError(f"Club with ID '{club_id}' does not exist.")

    # Campus cross-check: Candidate student must belong to the same campus as the club
    if student["campus"].strip().lower() != club["campus"].strip().lower():
        raise ValueError(f"CAMPUS_MISMATCH: Student '{student['name']}' is enrolled in '{student['campus']}' but club '{club['name']}' is assigned to '{club['campus']}'. Candidate and club must belong to the same campus.")

    normalized_pos = "Vice President" if "vice" in (position or "").strip().lower() else "President"
    cand_id = candidate_id or f"cand-{int(datetime.now().timestamp() * 1000)}"
    with get_db() as conn:
        conn.execute("""
            INSERT INTO candidates (id, student_id, club_id, position, votes_count, image_url, manifesto)
            VALUES (?, ?, ?, ?, 0, ?, ?)
        """, (cand_id, student_id.strip(), club_id.strip(), normalized_pos, image_url.strip() if image_url else None, manifesto.strip() if manifesto else None))
        conn.commit()
    return get_candidate_by_id(cand_id)


def update_candidate(
    candidate_id: str,
    position: Optional[str] = None,
    image_url: Optional[str] = None,
    manifesto: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    """
    Update candidate office position, Cloudinary photo URL, or campaign manifesto.
    """
    cand = get_candidate_by_id(candidate_id)
    if not cand:
        return None

    updates = []
    params = []
    if position is not None:
        normalized_pos = "Vice President" if "vice" in position.strip().lower() else "President"
        updates.append("position = ?")
        params.append(normalized_pos)
    if image_url is not None:
        updates.append("image_url = ?")
        params.append(image_url.strip() if image_url else None)
    if manifesto is not None:
        updates.append("manifesto = ?")
        params.append(manifesto.strip() if manifesto else None)

    if updates:
        params.append(candidate_id.strip())
        with get_db() as conn:
            conn.execute(f"UPDATE candidates SET {', '.join(updates)} WHERE id = ?", params)
            conn.commit()

    return get_candidate_by_id(candidate_id)


def get_all_candidates(campus: Optional[str] = None, min_age_seconds: int = 0) -> List[Dict[str, Any]]:
    """
    Fetch all candidates across clubs and campuses with their current vote counts.
    Supports optional min_age_seconds delay for public/superadmin portals.
    """
    with get_db() as conn:
        params = []
        if min_age_seconds > 0:
            cutoff = (datetime.now() - timedelta(seconds=min_age_seconds)).strftime("%Y-%m-%d %H:%M:%S")
            vote_subquery = "SELECT COUNT(*) FROM votes v WHERE (v.candidate_id = c.id OR LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(c.student_id))) AND v.created_at <= ?"
            params.append(cutoff)
        else:
            vote_subquery = "SELECT COUNT(*) FROM votes v WHERE (v.candidate_id = c.id OR LOWER(TRIM(v.candidate_id)) = LOWER(TRIM(c.student_id)))"

        query = f"""
            SELECT 
                c.id,
                c.student_id,
                s.name AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                s.campus AS student_campus,
                c.club_id,
                cl.name AS club_name,
                cl.campus AS club_campus,
                COALESCE(c.position, 'President') AS position,
                COALESCE(({vote_subquery}), 0) AS votes_count,
                COALESCE(c.image_url, '') AS image_url,
                COALESCE(c.manifesto, '') AS manifesto,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
        """
        if campus:
            query += " WHERE LOWER(cl.campus) = LOWER(?) OR LOWER(s.campus) = LOWER(?)"
            params.extend([campus.strip(), campus.strip()])
        query += " ORDER BY cl.name ASC, c.position ASC, votes_count DESC, s.name ASC"
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]


def reset_candidate_votes(candidate_id: str) -> Optional[Dict[str, Any]]:
    """
    Reset the vote count of a specific candidate to 0.
    """
    with get_db() as conn:
        cursor = conn.execute("""
            UPDATE candidates
            SET votes_count = 0
            WHERE id = ?
        """, (candidate_id.strip(),))
        conn.commit()
        if cursor.rowcount == 0:
            return None
    return get_candidate_by_id(candidate_id)


def reset_all_candidates_votes(club_id: Optional[str] = None, campus: Optional[str] = None) -> int:
    """
    Reset vote counts for all candidates, optionally filtered by club or campus.
    """
    with get_db() as conn:
        if club_id:
            cursor = conn.execute("UPDATE candidates SET votes_count = 0 WHERE club_id = ?", (club_id.strip(),))
        elif campus:
            cursor = conn.execute("""
                UPDATE candidates 
                SET votes_count = 0 
                WHERE club_id IN (SELECT id FROM clubs WHERE LOWER(campus) = LOWER(?))
            """, (campus.strip(),))
        else:
            cursor = conn.execute("UPDATE candidates SET votes_count = 0")
        conn.commit()
        return cursor.rowcount


def delete_candidate(candidate_id: str) -> bool:
    """
    Remove a candidate by ID.
    """
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM candidates WHERE id = ?", (candidate_id,))
        conn.commit()
        return cursor.rowcount > 0
