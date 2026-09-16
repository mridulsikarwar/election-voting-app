import sqlite3
import os
import uuid
from datetime import datetime
from typing import Optional, List, Dict, Any

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
DB_PATH = os.path.join(DATA_DIR, "election.db")

os.makedirs(DATA_DIR, exist_ok=True)


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    return conn


def init_db():
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. Admins Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admins (
                id TEXT PRIMARY KEY,
                username TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                full_name TEXT,
                role TEXT DEFAULT 'admin',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # Migration check for existing admins table columns
        cursor.execute("PRAGMA table_info(admins);")
        admin_cols = [r["name"] for r in cursor.fetchall()]
        if "full_name" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN full_name TEXT;")
        if "role" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN role TEXT DEFAULT 'admin';")
        if "created_at" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN created_at DATETIME;")

        # 2. Campuses Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS campuses (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL UNIQUE,
                code TEXT NOT NULL UNIQUE,
                location TEXT,
                description TEXT,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 3. Students Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS students (
                enrollment_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE,
                department TEXT,
                campus TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 4. Clubs Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS clubs (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                campus TEXT NOT NULL,
                description TEXT,
                is_active INTEGER NOT NULL DEFAULT 1,
                updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 5. Candidates Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS candidates (
                id TEXT PRIMARY KEY,
                student_id TEXT NOT NULL UNIQUE,
                club_id TEXT NOT NULL,
                votes_count INTEGER NOT NULL DEFAULT 0,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (student_id) REFERENCES students(enrollment_id) ON DELETE CASCADE,
                FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE CASCADE
            );
        """)

        # 6. Votes Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS votes (
                id TEXT PRIMARY KEY,
                student_id TEXT NOT NULL,
                candidate_id TEXT NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (student_id) REFERENCES students(enrollment_id) ON DELETE RESTRICT,
                FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE RESTRICT
            );
        """)

        # Indexes
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_candidates_club ON candidates(club_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_student ON votes(student_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_candidate ON votes(candidate_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_students_campus ON students(campus);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_clubs_campus ON clubs(campus);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_campuses_name ON campuses(name);")

        # Default Admin Credentials
        cursor.execute("SELECT COUNT(*) AS count FROM admins")
        if cursor.fetchone()["count"] == 0:
            cursor.execute("INSERT INTO admins (id, username, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)", 
                           ("ADM-OFFICER-01", "admin", "admin123", "Chief Election Officer", "admin"))
            cursor.execute("INSERT INTO admins (id, username, password_hash, full_name, role) VALUES (?, ?, ?, ?, ?)", 
                           ("ADM-SUPER-01", "superadmin", "supersecret123", "System Administrator", "superadmin"))
        else:
            # Ensure unique officer ID ADM-OFFICER-01 exists
            cursor.execute("SELECT 1 FROM admins WHERE id = 'ADM-OFFICER-01'")
            if not cursor.fetchone():
                cursor.execute("""
                    INSERT OR REPLACE INTO admins (id, username, password_hash, full_name, role) 
                    VALUES ('ADM-OFFICER-01', 'admin', 'admin123', 'Chief Election Officer', 'admin')
                """)

        conn.commit()



# ============================================================================
# CAMPUS OPERATIONS
# ============================================================================

def get_campuses(active_only: bool = False) -> List[Dict[str, Any]]:
    with get_db() as conn:
        query = "SELECT * FROM campuses"
        if active_only:
            query += " WHERE is_active = 1"
        query += " ORDER BY name ASC"
        rows = conn.execute(query).fetchall()
        
        results = []
        for r in rows:
            c = dict(r)
            # Count students, clubs, candidates in this campus
            s_count = conn.execute("SELECT COUNT(*) AS count FROM students WHERE LOWER(campus) = LOWER(?)", (c["name"],)).fetchone()["count"]
            cl_count = conn.execute("SELECT COUNT(*) AS count FROM clubs WHERE LOWER(campus) = LOWER(?)", (c["name"],)).fetchone()["count"]
            cand_count = conn.execute("""
                SELECT COUNT(*) AS count FROM candidates cand
                JOIN clubs cl ON cand.club_id = cl.id
                WHERE LOWER(cl.campus) = LOWER(?)
            """, (c["name"],)).fetchone()["count"]
            v_count = conn.execute("""
                SELECT COUNT(*) AS count FROM votes v
                JOIN candidates cand ON v.candidate_id = cand.id
                JOIN clubs cl ON cand.club_id = cl.id
                WHERE LOWER(cl.campus) = LOWER(?)
            """, (c["name"],)).fetchone()["count"]
            
            c["students_count"] = s_count
            c["clubs_count"] = cl_count
            c["candidates_count"] = cand_count
            c["votes_count"] = v_count
            results.append(c)
        return results


def get_campus_by_id(campus_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM campuses WHERE id = ? OR LOWER(name) = LOWER(?)", (campus_id, campus_id)).fetchone()
        return dict(row) if row else None


def add_campus(name: str, code: str, location: Optional[str] = None, description: Optional[str] = None) -> Dict[str, Any]:
    cid = f"campus-{int(datetime.now().timestamp() * 1000)}"
    clean_name = name.strip()
    with get_db() as conn:
        conn.execute("""
            INSERT INTO campuses (id, name, code, location, description, is_active)
            VALUES (?, ?, ?, ?, ?, 1)
        """, (cid, clean_name, code.strip().upper(), location.strip() if location else None, description.strip() if description else None))
        conn.commit()
    ensure_campus_clubs(clean_name)
    return get_campus_by_id(cid)


def update_campus(campus_id: str, name: Optional[str] = None, code: Optional[str] = None, 
                  location: Optional[str] = None, description: Optional[str] = None, 
                  is_active: Optional[int] = None) -> Optional[Dict[str, Any]]:
    campus = get_campus_by_id(campus_id)
    if not campus:
        return None
    old_name = campus["name"]
    new_name = name.strip() if name else campus["name"]
    new_code = code.strip().upper() if code else campus["code"]
    new_loc = location.strip() if location is not None else campus["location"]
    new_desc = description.strip() if description is not None else campus["description"]
    new_active = is_active if is_active is not None else campus["is_active"]

    with get_db() as conn:
        conn.execute("""
            UPDATE campuses 
            SET name = ?, code = ?, location = ?, description = ?, is_active = ?
            WHERE id = ?
        """, (new_name, new_code, new_loc, new_desc, new_active, campus["id"]))

        # If campus name changed, update linked students and clubs
        if new_name != old_name:
            conn.execute("UPDATE students SET campus = ? WHERE LOWER(campus) = LOWER(?)", (new_name, old_name))
            conn.execute("UPDATE clubs SET campus = ? WHERE LOWER(campus) = LOWER(?)", (new_name, old_name))

        conn.commit()
    return get_campus_by_id(campus["id"])


def delete_campus(campus_id: str) -> bool:
    campus = get_campus_by_id(campus_id)
    if not campus:
        return False
    with get_db() as conn:
        # Check if any students or clubs exist in this campus
        has_students = conn.execute("SELECT 1 FROM students WHERE LOWER(campus) = LOWER(?)", (campus["name"],)).fetchone()
        has_clubs = conn.execute("SELECT 1 FROM clubs WHERE LOWER(campus) = LOWER(?)", (campus["name"],)).fetchone()
        if has_students or has_clubs:
            raise ValueError(f"Cannot delete campus '{campus['name']}' because registered students or clubs are linked to it. Please reassign them first.")
        
        cursor = conn.execute("DELETE FROM campuses WHERE id = ?", (campus["id"],))
        conn.commit()
        return cursor.rowcount > 0


# ============================================================================
# STUDENTS OPERATIONS
# ============================================================================

def get_students(campus: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_db() as conn:
        if campus:
            rows = conn.execute("SELECT * FROM students WHERE LOWER(campus) = LOWER(?) ORDER BY name ASC", (campus.strip(),)).fetchall()
        else:
            rows = conn.execute("SELECT * FROM students ORDER BY name ASC").fetchall()
        return [dict(row) for row in rows]


def get_student_by_id(enrollment_id: str) -> Optional[Dict[str, Any]]:
    if not enrollment_id:
        return None
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM students WHERE LOWER(enrollment_id) = LOWER(?)", 
            (enrollment_id.strip(),)
        ).fetchone()
        return dict(row) if row else None


def get_student_by_email(email: str) -> Optional[Dict[str, Any]]:
    if not email:
        return None
    clean = email.strip().lower()
    
    with get_db() as conn:
        # 1. Exact email match (case-insensitive)
        row = conn.execute(
            "SELECT * FROM students WHERE LOWER(TRIM(email)) = LOWER(?)", 
            (clean,)
        ).fetchone()
        if row:
            return dict(row)

        # 2. Exact enrollment ID match (case-insensitive)
        row = conn.execute(
            "SELECT * FROM students WHERE LOWER(TRIM(enrollment_id)) = LOWER(?)", 
            (clean,)
        ).fetchone()
        if row:
            return dict(row)

        # 3. Exact normalized username match for identical email domain
        if '@' in clean:
            uname, domain = clean.split('@', 1)
            norm_uname = uname.replace('.', '').replace('_', '').replace('-', '')
            
            rows = conn.execute("SELECT * FROM students WHERE email IS NOT NULL AND email != ''").fetchall()
            for r in rows:
                db_email = r["email"].strip().lower()
                if '@' in db_email:
                    db_u, db_d = db_email.split('@', 1)
                    db_norm_u = db_u.replace('.', '').replace('_', '').replace('-', '')
                    # Only match if same domain and exact normalized username
                    if db_d == domain and db_norm_u == norm_uname:
                        return dict(r)

        return None


def get_student_by_email_or_id(identifier: str) -> Optional[Dict[str, Any]]:
    return get_student_by_email(identifier)


STANDARD_CLUBS = [
    ("Tech Club", "Software development, artificial intelligence, competitive programming, web & app tech, cybersecurity, and open source hackathons."),
    ("Cultural Club", "Music, classical and modern dance, theater, fine arts, photography, drama productions, and annual campus cultural fests."),
    ("Content Club", "Digital media, technical writing, journalism, video production, campus podcasts, and storytelling."),
    ("Business Club", "Entrepreneurship, startup incubation, finance simulations, business case studies, and investing."),
    ("Robotics Club", "Autonomous robots, drones, IoT hardware, mechatronics, sensors, and embedded systems."),
    ("Sports Club", "Athletics, football, cricket, badminton, basketball championships, and fitness tournaments.")
]


def ensure_campus_clubs(campus_name: str):
    """
    Ensures that the 6 standard clubs exist for the given campus.
    """
    if not campus_name or not str(campus_name).strip():
        return
    c_name = str(campus_name).strip()
    with get_db() as conn:
        for club_name, club_desc in STANDARD_CLUBS:
            existing = conn.execute(
                "SELECT 1 FROM clubs WHERE LOWER(campus) = LOWER(?) AND LOWER(name) = LOWER(?)",
                (c_name, club_name)
            ).fetchone()
            if not existing:
                cid = f"club-{uuid.uuid4().hex[:8]}"
                conn.execute("""
                    INSERT INTO clubs (id, name, campus, description, is_active)
                    VALUES (?, ?, ?, ?, 1)
                """, (cid, club_name, c_name, club_desc))
        conn.commit()


def normalize_campus_name(raw_campus: Optional[str], default_campus: str = "Bengaluru Campus") -> str:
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


def add_student(enrollment_id: str, name: str, email: Optional[str] = None, 
                department: Optional[str] = None, campus: str = "Bengaluru Campus") -> Dict[str, Any]:
    norm_campus = normalize_campus_name(campus)
    with get_db() as conn:
        conn.execute("""
            INSERT INTO students (enrollment_id, name, email, department, campus)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(enrollment_id) DO UPDATE SET
                name = excluded.name,
                email = excluded.email,
                department = excluded.department,
                campus = excluded.campus
        """, (enrollment_id.strip(), name.strip(), email.strip() if email else None, 
              department.strip() if department else None, norm_campus))
        conn.commit()
    return get_student_by_id(enrollment_id)


def bulk_add_students(students_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Bulk insert or update a list of students in a single transaction.
    """
    successful = 0
    errors = []
    
    with get_db() as conn:
        for idx, item in enumerate(students_data, 1):
            enrollment_id = str(item.get("enrollment_id") or item.get("Enrollment ID") or "").strip()
            name = str(item.get("name") or item.get("Name") or "").strip()
            email = str(item.get("email") or item.get("Student Campus email") or item.get("Email") or "").strip() or None
            department = str(item.get("department") or item.get("School") or item.get("Department") or "").strip() or None
            raw_campus = str(item.get("campus") or item.get("Center") or item.get("Campus") or "").strip()
            campus = normalize_campus_name(raw_campus)
            
            if not enrollment_id or not name:
                errors.append(f"Row {idx}: Missing Enrollment ID or Name.")
                continue
                
            try:
                conn.execute("""
                    INSERT INTO students (enrollment_id, name, email, department, campus)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(enrollment_id) DO UPDATE SET
                        name = excluded.name,
                        email = excluded.email,
                        department = excluded.department,
                        campus = excluded.campus
                """, (enrollment_id, name, email, department, campus))
                successful += 1
            except Exception as e:
                errors.append(f"Row {idx} ({enrollment_id}): {str(e)}")
        conn.commit()
        
    return {
        "total_processed": len(students_data),
        "successful_records": successful,
        "errors": errors
    }


def delete_student(enrollment_id: str) -> bool:
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM candidates WHERE student_id = ?", (enrollment_id.strip(),))
        cursor.execute("DELETE FROM students WHERE enrollment_id = ?", (enrollment_id.strip(),))
        conn.commit()
        return cursor.rowcount > 0


def clear_all_students(campus: Optional[str] = None) -> int:
    """
    Deletes students and any linked candidates.
    If campus is specified, deletes only students belonging to that campus.
    """
    with get_db() as conn:
        cursor = conn.cursor()
        if campus and campus.strip():
            norm = normalize_campus_name(campus)
            cursor.execute("""
                DELETE FROM candidates 
                WHERE student_id IN (SELECT enrollment_id FROM students WHERE LOWER(campus) = LOWER(?))
            """, (norm,))
            cursor.execute("DELETE FROM students WHERE LOWER(campus) = LOWER(?)", (norm,))
        else:
            cursor.execute("DELETE FROM candidates")
            cursor.execute("DELETE FROM students")
        conn.commit()
        return cursor.rowcount



# ============================================================================
# CLUBS OPERATIONS
# ============================================================================

def get_clubs(active_only: bool = True, campus: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_db() as conn:
        query = "SELECT * FROM clubs WHERE 1=1"
        params = []
        if active_only:
            query += " AND is_active = 1"
        if campus:
            query += " AND LOWER(campus) = LOWER(?)"
            params.append(campus.strip())
        query += " ORDER BY name ASC"
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]


def get_club_by_id(club_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        row = conn.execute("SELECT * FROM clubs WHERE id = ?", (club_id,)).fetchone()
        return dict(row) if row else None


def add_club(name: str, campus: str, description: Optional[str] = None, club_id: Optional[str] = None) -> Dict[str, Any]:
    cid = club_id or f"club-{int(datetime.now().timestamp() * 1000)}"
    with get_db() as conn:
        conn.execute("""
            INSERT INTO clubs (id, name, campus, description, is_active)
            VALUES (?, ?, ?, ?, 1)
        """, (cid, name.strip(), campus.strip(), description.strip() if description else None))
        conn.commit()
    return get_club_by_id(cid)


def update_club(club_id: str, name: Optional[str] = None, campus: Optional[str] = None, 
                description: Optional[str] = None, is_active: Optional[int] = None) -> Optional[Dict[str, Any]]:
    club = get_club_by_id(club_id)
    if not club:
        return None
    new_name = name.strip() if name else club["name"]
    new_campus = campus.strip() if campus else club["campus"]
    new_desc = description.strip() if description is not None else club["description"]
    new_active = is_active if is_active is not None else club["is_active"]

    with get_db() as conn:
        conn.execute("""
            UPDATE clubs 
            SET name = ?, campus = ?, description = ?, is_active = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        """, (new_name, new_campus, new_desc, new_active, club_id))
        conn.commit()
    return get_club_by_id(club_id)


# ============================================================================
# CANDIDATES OPERATIONS
# ============================================================================

def get_candidates_by_club(club_id: str) -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("""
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
                c.votes_count,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
            WHERE c.club_id = ?
            ORDER BY c.votes_count DESC, s.name ASC
        """, (club_id,)).fetchall()
        return [dict(row) for row in rows]


def get_candidate_by_id(candidate_id: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        row = conn.execute("""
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
                c.votes_count,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
            WHERE c.id = ?
        """, (candidate_id,)).fetchone()
        return dict(row) if row else None


def add_candidate(student_id: str, club_id: str, candidate_id: Optional[str] = None) -> Dict[str, Any]:
    student = get_student_by_id(student_id)
    if not student:
        raise ValueError(f"Student with ID '{student_id}' does not exist in student registry.")
    
    club = get_club_by_id(club_id)
    if not club:
        raise ValueError(f"Club with ID '{club_id}' does not exist.")

    # Campus cross-check: Candidate student must belong to the same campus as the club
    if student["campus"].strip().lower() != club["campus"].strip().lower():
        raise ValueError(f"CAMPUS_MISMATCH: Student '{student['name']}' is enrolled in '{student['campus']}' but club '{club['name']}' is assigned to '{club['campus']}'. Candidate and club must belong to the same campus.")

    cand_id = candidate_id or f"cand-{int(datetime.now().timestamp() * 1000)}"
    with get_db() as conn:
        conn.execute("""
            INSERT INTO candidates (id, student_id, club_id, votes_count)
            VALUES (?, ?, ?, 0)
        """, (cand_id, student_id.strip(), club_id.strip()))
        conn.commit()
    return get_candidate_by_id(cand_id)


def delete_candidate(candidate_id: str) -> bool:
    with get_db() as conn:
        cursor = conn.execute("DELETE FROM candidates WHERE id = ?", (candidate_id,))
        conn.commit()
        return cursor.rowcount > 0


# ============================================================================
# VOTING & TURNOUT OPERATIONS
# ============================================================================

def has_student_voted_in_club(student_id: str, club_id: str) -> bool:
    with get_db() as conn:
        row = conn.execute("""
            SELECT 1 FROM votes v
            JOIN candidates c ON v.candidate_id = c.id
            WHERE LOWER(v.student_id) = LOWER(?) AND c.club_id = ?
        """, (student_id.strip(), club_id.strip())).fetchone()
        return bool(row)


def cast_vote(student_id: str, candidate_id: str) -> Dict[str, Any]:
    """Single-club vote helper (delegates to multi-vote flow for strict campus validation)."""
    candidate = get_candidate_by_id(candidate_id)
    if not candidate:
        raise ValueError(f"CANDIDATE_NOT_FOUND: Candidate '{candidate_id}' does not exist.")
    
    multi_res = cast_multi_votes(
        student_identifier=student_id,
        vote_selections=[{"club_id": candidate["club_id"], "candidate_id": candidate_id}]
    )
    return multi_res["ballots"][0]


def cast_multi_votes(student_identifier: str, vote_selections: List[Dict[str, str]]) -> Dict[str, Any]:
    """
    Atomically cast multiple club selections in one seamless submission.
    Validates:
      1. Student exists and identifies their registered campus.
      2. Every selected club and candidate belongs to the student's registered campus.
      3. Student has not already voted in any of the selected clubs.
      4. Single atomic SQLite transaction increments counters and records vote logs.
    """
    student = get_student_by_email_or_id(student_identifier)
    if not student:
        raise ValueError(f"STUDENT_NOT_FOUND: Student '{student_identifier}' is not registered in the system.")

    if not vote_selections or len(vote_selections) == 0:
        raise ValueError("NO_VOTES: No club candidate selections were provided.")

    student_campus = student["campus"].strip()
    student_enrollment = student["enrollment_id"]
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    # Step 1: Pre-validation of all selections
    validated_votes = []
    seen_clubs = set()

    for item in vote_selections:
        club_id = item.get("club_id")
        candidate_id = item.get("candidate_id")

        if not club_id or not candidate_id:
            raise ValueError("INVALID_PAYLOAD: Each vote must specify both club_id and candidate_id.")

        if club_id in seen_clubs:
            raise ValueError(f"DUPLICATE_SELECTION: Multiple candidate selections submitted for club '{club_id}'.")
        seen_clubs.add(club_id)

        club = get_club_by_id(club_id)
        if not club:
            raise ValueError(f"CLUB_NOT_FOUND: Club '{club_id}' does not exist.")

        # STRICT CAMPUS ACCESS CHECK
        if club["campus"].strip().lower() != student_campus.lower():
            raise ValueError(
                f"CAMPUS_ACCESS_DENIED: Student '{student['name']}' belongs to '{student_campus}', "
                f"but club '{club['name']}' is restricted to '{club['campus']}'."
            )

        candidate = get_candidate_by_id(candidate_id)
        if not candidate:
            raise ValueError(f"CANDIDATE_NOT_FOUND: Candidate '{candidate_id}' does not exist.")

        if candidate["club_id"] != club_id:
            raise ValueError(f"CANDIDATE_MISMATCH: Candidate '{candidate['student_name']}' does not belong to club '{club['name']}'.")

        # Duplicate Vote check
        if has_student_voted_in_club(student_enrollment, club_id):
            raise ValueError(f"DUPLICATE_VOTE: You have already cast a ballot for '{club['name']}'.")

        validated_votes.append({
            "club_id": club_id,
            "club_name": club["name"],
            "candidate_id": candidate_id,
            "candidate_name": candidate["student_name"],
            "candidate_department": candidate["student_department"]
        })

    # Step 2: Atomic SQLite Transaction
    receipt_codes = []
    ballot_details = []

    with get_db() as conn:
        for v in validated_votes:
            vote_id = f"VOTE-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:6].upper()}"
            conn.execute("""
                INSERT INTO votes (id, student_id, candidate_id, created_at)
                VALUES (?, ?, ?, ?)
            """, (vote_id, student_enrollment, v["candidate_id"], now_iso))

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


def get_all_votes_with_details(campus: Optional[str] = None) -> List[Dict[str, Any]]:
    with get_db() as conn:
        query = """
            SELECT 
                v.id AS vote_id,
                v.student_id,
                s.name AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                s.campus AS student_campus,
                c.club_id,
                cl.name AS club_name,
                cl.campus AS club_campus,
                c.id AS candidate_id,
                cand_s.name AS candidate_name,
                v.created_at AS voted_at
            FROM votes v
            JOIN students s ON v.student_id = s.enrollment_id
            JOIN candidates c ON v.candidate_id = c.id
            JOIN students cand_s ON c.student_id = cand_s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
        """
        params = []
        if campus:
            query += " WHERE LOWER(cl.campus) = LOWER(?) OR LOWER(s.campus) = LOWER(?)"
            params.extend([campus.strip(), campus.strip()])
        query += " ORDER BY v.created_at DESC"
        rows = conn.execute(query, params).fetchall()
        return [dict(row) for row in rows]


def get_total_votes_count(campus: Optional[str] = None) -> int:
    with get_db() as conn:
        if campus:
            row = conn.execute("""
                SELECT COUNT(*) AS count FROM votes v
                JOIN candidates c ON v.candidate_id = c.id
                JOIN clubs cl ON c.club_id = cl.id
                WHERE LOWER(cl.campus) = LOWER(?)
            """, (campus.strip(),)).fetchone()
        else:
            row = conn.execute("SELECT COUNT(*) AS count FROM votes").fetchone()
        return row["count"] if row else 0


def authenticate_admin(admin_id_or_username: str, password: str) -> Optional[Dict[str, Any]]:
    if not admin_id_or_username or not password:
        return None
    with get_db() as conn:
        row = conn.execute(
            """SELECT id, username, full_name, role FROM admins 
               WHERE (LOWER(username) = LOWER(?) OR LOWER(id) = LOWER(?)) 
               AND password_hash = ?""", 
            (admin_id_or_username.strip(), admin_id_or_username.strip(), password.strip())
        ).fetchone()
        return dict(row) if row else None


# Auto-initialize DB tables on module load
init_db()
