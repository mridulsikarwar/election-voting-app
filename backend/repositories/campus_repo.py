from datetime import datetime
from typing import Optional, List, Dict, Any
from core.database import get_db
from core.voting_gate import set_campus_voting_state, sync_campus_voting_state


def normalize_campus_name(raw_campus: Optional[str], default_campus: str = "Bengaluru Campus") -> str:
    """
    Normalizes messy or abbreviated campus names against database campuses and fallback aliases.
    """
    if not raw_campus or not str(raw_campus).strip():
        return default_campus
    raw = str(raw_campus).strip()
    raw_clean = raw.lower().replace("campus", "").replace("center", "").strip()

    # Query all existing campuses from database
    try:
        with get_db() as conn:
            campuses = conn.execute("SELECT name, code FROM campuses").fetchall()
            for c in campuses:
                c_name = c["name"]
                c_clean = c_name.lower().replace("campus", "").replace("center", "").strip()
                c_code = c["code"].lower()
                
                # Check exact or cleaned matches
                if raw.lower() == c_name.lower() or raw.lower() == c_code:
                    return c_name
                if raw_clean and (raw_clean == c_clean or raw_clean in c_clean or c_clean in raw_clean):
                    return c_name
    except Exception:
        pass

    # Hardcoded aliases as fallback
    raw_lower = raw.lower()
    if "bengaluru" in raw_lower or "bangalore" in raw_lower or raw_lower == "blr":
        return "Bengaluru Campus"
    elif "noida" in raw_lower or raw_lower == "noi":
        return "Noida Campus"
    elif "lucknow" in raw_lower or raw_lower == "lko":
        return "Lucknow Campus"
    elif "pune" in raw_lower or raw_lower == "pun":
        return "Pune Campus"
    elif "patna" in raw_lower or raw_lower == "pat" or raw_lower == "pta":
        return "Patna Campus"
    elif "delhi" in raw_lower or raw_lower == "dli" or raw_lower == "del":
        return "Delhi Campus"
    elif "indore" in raw_lower or raw_lower == "ind":
        return "Indore Campus"

    if not raw.lower().endswith("campus"):
        return f"{raw} Campus"

    return raw


def get_campuses(active_only: bool = False) -> List[Dict[str, Any]]:
    """
    List all campuses with aggregated counts for students, clubs, candidates, and votes.
    Includes is_voting_active status for independent campus voting control.
    Optimized with single batch aggregation.
    """
    with get_db() as conn:
        query = """
            SELECT 
                c.id, c.name, c.code, c.location, c.description, c.is_active, c.is_voting_active, c.created_at,
                COALESCE(s.cnt, 0) AS students_count,
                COALESCE(cl.cnt, 0) AS clubs_count,
                COALESCE(cand.cnt, 0) AS candidates_count,
                COALESCE(v.cnt, 0) AS votes_count
            FROM campuses c
            LEFT JOIN (
                SELECT LOWER(campus) AS campus_name, COUNT(*) AS cnt
                FROM students
                GROUP BY LOWER(campus)
            ) s ON LOWER(c.name) = s.campus_name
            LEFT JOIN (
                SELECT LOWER(campus) AS campus_name, COUNT(*) AS cnt
                FROM clubs
                GROUP BY LOWER(campus)
            ) cl ON LOWER(c.name) = cl.campus_name
            LEFT JOIN (
                SELECT LOWER(cl_inner.campus) AS campus_name, COUNT(*) AS cnt
                FROM candidates cand
                JOIN clubs cl_inner ON cand.club_id = cl_inner.id
                GROUP BY LOWER(cl_inner.campus)
            ) cand ON LOWER(c.name) = cand.campus_name
            LEFT JOIN (
                SELECT LOWER(cl_inner2.campus) AS campus_name, COUNT(*) AS cnt
                FROM votes v
                JOIN clubs cl_inner2 ON v.club_id = cl_inner2.id
                GROUP BY LOWER(cl_inner2.campus)
            ) v ON LOWER(c.name) = v.campus_name
        """
        if active_only:
            query += " WHERE c.is_active = 1"
        query += " ORDER BY c.name ASC"
        
        rows = conn.execute(query).fetchall()
        results = []
        for r in rows:
            c = dict(r)
            c["is_voting_active"] = c.get("is_voting_active", 1)
            c["voting_status"] = "active" if c["is_voting_active"] else "stopped"
            sync_campus_voting_state(c["name"], bool(c["is_voting_active"] == 1))
            results.append(c)
        return results


def get_campus_by_id(campus_id: str) -> Optional[Dict[str, Any]]:
    """
    Fetch a campus by its UUID, case-insensitive name, code, or normalized alias.
    """
    if not campus_id or not str(campus_id).strip():
        return None
    cid = str(campus_id).strip()
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM campuses WHERE id = ? OR LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?)", 
            (cid, cid, cid)
        ).fetchone()
        if not row:
            norm = normalize_campus_name(cid)
            row = conn.execute(
                "SELECT * FROM campuses WHERE id = ? OR LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?)",
                (norm, norm, norm)
            ).fetchone()
        if not row:
            return None
        res = dict(row)
        res["is_voting_active"] = int(res.get("is_voting_active", 1))
        res["voting_status"] = "active" if res["is_voting_active"] == 1 else "stopped"
        sync_campus_voting_state(res["name"], res["is_voting_active"] == 1)
        return res


def add_campus(name: str, code: str, location: Optional[str] = None, description: Optional[str] = None, is_voting_active: int = 1) -> Dict[str, Any]:
    """
    Create a new campus record and initialize standard clubs.
    """
    from repositories.club_repo import ensure_campus_clubs
    cid = f"campus-{int(datetime.now().timestamp() * 1000)}"
    clean_name = name.strip()
    with get_db() as conn:
        conn.execute("""
            INSERT INTO campuses (id, name, code, location, description, is_active, is_voting_active)
            VALUES (?, ?, ?, ?, ?, 1, ?)
        """, (cid, clean_name, code.strip().upper(), location.strip() if location else None, description.strip() if description else None, 1 if is_voting_active else 0))
        conn.commit()
    set_campus_voting_state(clean_name, bool(is_voting_active))
    ensure_campus_clubs(clean_name)
    return get_campus_by_id(cid)


def update_campus(campus_id: str, name: Optional[str] = None, code: Optional[str] = None, 
                  location: Optional[str] = None, description: Optional[str] = None, 
                  is_active: Optional[int] = None, is_voting_active: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """
    Update campus details. If name changed, cascades update to linked students and clubs.
    """
    campus = get_campus_by_id(campus_id)
    if not campus:
        return None
    old_name = campus["name"]
    new_name = name.strip() if (name and name.strip()) else campus["name"]
    new_code = code.strip().upper() if (code and code.strip()) else campus["code"]
    new_loc = (location.strip() or None) if location is not None else campus["location"]
    new_desc = (description.strip() or None) if description is not None else campus["description"]
    new_active = is_active if is_active is not None else campus["is_active"]
    new_voting = is_voting_active if is_voting_active is not None else campus.get("is_voting_active", 1)

    with get_db() as conn:
        conn.execute("""
            UPDATE campuses 
            SET name = ?, code = ?, location = ?, description = ?, is_active = ?, is_voting_active = ?
            WHERE id = ?
        """, (new_name, new_code, new_loc, new_desc, new_active, 1 if new_voting else 0, campus["id"]))

        # If campus name changed, update linked students and clubs
        if new_name != old_name:
            conn.execute("UPDATE students SET campus = ? WHERE LOWER(campus) = LOWER(?)", (new_name, old_name))
            conn.execute("UPDATE clubs SET campus = ? WHERE LOWER(campus) = LOWER(?)", (new_name, old_name))

        conn.commit()
    if is_voting_active is not None or new_name != old_name:
        set_campus_voting_state(new_name, bool(new_voting))
    return get_campus_by_id(campus["id"])


def toggle_campus_voting(campus_id_or_name: str, is_voting_active: Optional[int] = None) -> Optional[Dict[str, Any]]:
    """
    Start or stop voting for an individual campus.
    Immediately updates the in-memory voting gate BEFORE committing to DB so any votes already
    in the queue prior to this moment can finish, while new votes are blocked before entering the queue.
    """
    campus = get_campus_by_id(campus_id_or_name)
    if not campus:
        return None
    
    current_status = campus.get("is_voting_active", 1)
    if is_voting_active is not None:
        target_status = 1 if is_voting_active else 0
    else:
        target_status = 0 if current_status == 1 else 1

    # Flip gate immediately so requests arriving from this instant onward cannot enter the queue
    set_campus_voting_state(campus["name"], target_status == 1)
    try:
        with get_db() as conn:
            conn.execute("UPDATE campuses SET is_voting_active = ? WHERE id = ?", (target_status, campus["id"]))
            conn.commit()
    except Exception:
        set_campus_voting_state(campus["name"], current_status == 1)
        raise

    return get_campus_by_id(campus["id"])


def delete_campus(campus_id: str, force: bool = False) -> bool:
    """
    Delete a campus. Automatically cleans up associated clubs and candidates.
    If students are still enrolled, requires force=True or explicit student reassignment.
    """
    campus = get_campus_by_id(campus_id)
    if not campus:
        return False
    c_name = campus["name"]
    with get_db() as conn:
        has_students = conn.execute("SELECT 1 FROM students WHERE LOWER(campus) = LOWER(?)", (c_name,)).fetchone()
        if has_students and not force:
            raise ValueError(f"Cannot delete campus '{c_name}' because registered students are assigned to it. Please delete or reassign students first.")
        
        # Cascade remove candidates in this campus
        conn.execute("""
            DELETE FROM candidates 
            WHERE club_id IN (SELECT id FROM clubs WHERE LOWER(campus) = LOWER(?))
        """, (c_name,))

        # Cascade remove clubs in this campus
        conn.execute("DELETE FROM clubs WHERE LOWER(campus) = LOWER(?)", (c_name,))

        # If force is true, also remove students
        if force and has_students:
            conn.execute("DELETE FROM students WHERE LOWER(campus) = LOWER(?)", (c_name,))

        cursor = conn.execute("DELETE FROM campuses WHERE id = ?", (campus["id"],))
        conn.commit()
        return cursor.rowcount > 0
