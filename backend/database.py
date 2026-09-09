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
                password_hash TEXT NOT NULL
            );
        """)

        # 2. Students Table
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

        # 3. Clubs Table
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

        # 4. Candidates Table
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

        # 5. Votes Table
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

        # Seed initial data if tables are empty
        cursor.execute("SELECT COUNT(*) AS count FROM admins")
        if cursor.fetchone()["count"] == 0:
            cursor.execute("INSERT INTO admins (id, username, password_hash) VALUES (?, ?, ?)", 
                           ("adm-1", "admin", "admin123"))
            cursor.execute("INSERT INTO admins (id, username, password_hash) VALUES (?, ?, ?)", 
                           ("adm-2", "superadmin", "supersecret123"))

        cursor.execute("SELECT COUNT(*) AS count FROM students")
        if cursor.fetchone()["count"] == 0:
            students_seed = [
                ('0801CS211001', 'Sarah Jenkins', 'sarah@campus.edu', 'Computer Science', 'Main Campus'),
                ('0801CS211002', 'David Chen', 'david@campus.edu', 'Electronics', 'Main Campus'),
                ('0801CS211003', 'Elena Rostova', 'elena@campus.edu', 'Robotics', 'North Campus'),
                ('0801CS211004', 'Marcus Vance', 'marcus@campus.edu', 'Cyber Security', 'North Campus'),
                ('0801CS211005', 'Aria Montgomery', 'aria@campus.edu', 'Design & Media', 'South Campus'),
                ('0801CS211006', 'Leo Sterling', 'leo@campus.edu', 'Fine Arts', 'South Campus'),
                ('0801CS211045', 'Mridul Sikarwar', 'mridul@campus.edu', 'Computer Science', 'Main Campus'),
            ]
            cursor.executemany("""
                INSERT INTO students (enrollment_id, name, email, department, campus)
                VALUES (?, ?, ?, ?, ?)
            """, students_seed)

        cursor.execute("SELECT COUNT(*) AS count FROM clubs")
        if cursor.fetchone()["count"] == 0:
            clubs_seed = [
                ('club-1', 'Apex Leadership Club', 'Main Campus', 'Leadership & Student Governance', 1),
                ('club-2', 'Tech & Robotics Society', 'North Campus', 'Robotics, AI & Software Innovation', 1),
                ('club-3', 'Cultural Arts & Media Union', 'South Campus', 'Performing Arts, Media & Literature', 1),
            ]
            cursor.executemany("""
                INSERT INTO clubs (id, name, campus, description, is_active)
                VALUES (?, ?, ?, ?, ?)
            """, clubs_seed)

        cursor.execute("SELECT COUNT(*) AS count FROM candidates")
        if cursor.fetchone()["count"] == 0:
            candidates_seed = [
                ('cand-1', '0801CS211001', 'club-1', 0),
                ('cand-2', '0801CS211002', 'club-1', 0),
                ('cand-3', '0801CS211003', 'club-2', 0),
                ('cand-4', '0801CS211004', 'club-2', 0),
                ('cand-5', '0801CS211005', 'club-3', 0),
                ('cand-6', '0801CS211006', 'club-3', 0),
            ]
            cursor.executemany("""
                INSERT INTO candidates (id, student_id, club_id, votes_count)
                VALUES (?, ?, ?, ?)
            """, candidates_seed)

        conn.commit()


# ============================================================================
# STUDENTS OPERATIONS
# ============================================================================

def get_students() -> List[Dict[str, Any]]:
    with get_db() as conn:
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

        # 3. Exact Gmail dot-insensitive match on same domain (e.g. mridul.sikarwar@domain == mridulsikarwar@domain)
        if '@' in clean:
            uname, domain = clean.split('@', 1)
            norm_uname = uname.replace('.', '').replace('_', '').replace('-', '')
            
            rows = conn.execute("SELECT * FROM students WHERE email IS NOT NULL AND email != ''").fetchall()
            for r in rows:
                db_email = r["email"].strip().lower()
                if '@' in db_email:
                    db_u, db_d = db_email.split('@', 1)
                    db_norm_u = db_u.replace('.', '').replace('_', '').replace('-', '')
                    # Same domain and exact normalized username equality
                    if db_d == domain and db_norm_u == norm_uname:
                        return dict(r)

        return None


def get_student_by_email_or_id(identifier: str) -> Optional[Dict[str, Any]]:
    return get_student_by_email(identifier)


def add_student(enrollment_id: str, name: str, email: Optional[str] = None, 
                department: Optional[str] = None, campus: str = "Main Campus") -> Dict[str, Any]:
    with get_db() as conn:
        conn.execute("""
            INSERT INTO students (enrollment_id, name, email, department, campus)
            VALUES (?, ?, ?, ?, ?)
        """, (enrollment_id.strip(), name.strip(), email.strip() if email else None, 
              department.strip() if department else None, campus.strip()))
        conn.commit()
    return get_student_by_id(enrollment_id)


# ============================================================================
# CLUBS OPERATIONS
# ============================================================================

def get_clubs(active_only: bool = True) -> List[Dict[str, Any]]:
    with get_db() as conn:
        query = "SELECT * FROM clubs"
        if active_only:
            query += " WHERE is_active = 1"
        query += " ORDER BY name ASC"
        rows = conn.execute(query).fetchall()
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
                c.votes_count,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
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
                c.votes_count,
                c.created_at
            FROM candidates c
            JOIN students s ON c.student_id = s.enrollment_id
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
    student = get_student_by_email_or_id(student_id)
    if not student:
        raise ValueError(f"STUDENT_NOT_FOUND: Student '{student_id}' is not registered.")

    candidate = get_candidate_by_id(candidate_id)
    if not candidate:
        raise ValueError(f"CANDIDATE_NOT_FOUND: Candidate '{candidate_id}' does not exist.")

    club_id = candidate["club_id"]
    club = get_club_by_id(club_id)

    if has_student_voted_in_club(student["enrollment_id"], club_id):
        raise ValueError(f"DUPLICATE_VOTE: Student '{student['enrollment_id']}' has already cast a vote in '{club['name'] if club else club_id}'.")

    vote_id = f"vote-{int(datetime.now().timestamp() * 1000)}-{uuid.uuid4().hex[:6]}"
    now_iso = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    with get_db() as conn:
        # Atomic transaction
        conn.execute("""
            INSERT INTO votes (id, student_id, candidate_id, created_at)
            VALUES (?, ?, ?, ?)
        """, (vote_id, student["enrollment_id"], candidate_id, now_iso))

        conn.execute("""
            UPDATE candidates
            SET votes_count = votes_count + 1
            WHERE id = ?
        """, (candidate_id,))

        conn.commit()

    updated_candidate = get_candidate_by_id(candidate_id)

    return {
        "vote_id": vote_id,
        "student_id": student["enrollment_id"],
        "student_name": student["name"],
        "student_email": student["email"],
        "club_id": club_id,
        "club_name": club["name"] if club else "Election Club",
        "candidate_id": candidate_id,
        "candidate_name": updated_candidate["student_name"],
        "timestamp": now_iso
    }


def get_all_votes_with_details() -> List[Dict[str, Any]]:
    with get_db() as conn:
        rows = conn.execute("""
            SELECT 
                v.id AS vote_id,
                v.student_id,
                s.name AS student_name,
                s.email AS student_email,
                s.department AS student_department,
                s.campus AS student_campus,
                c.club_id,
                cl.name AS club_name,
                c.id AS candidate_id,
                cand_s.name AS candidate_name,
                v.created_at AS voted_at
            FROM votes v
            JOIN students s ON v.student_id = s.enrollment_id
            JOIN candidates c ON v.candidate_id = c.id
            JOIN students cand_s ON c.student_id = cand_s.enrollment_id
            JOIN clubs cl ON c.club_id = cl.id
            ORDER BY v.created_at DESC
        """).fetchall()
        return [dict(row) for row in rows]


def get_total_votes_count() -> int:
    with get_db() as conn:
        row = conn.execute("SELECT COUNT(*) AS count FROM votes").fetchone()
        return row["count"] if row else 0


def authenticate_admin(username: str, password: str) -> Optional[Dict[str, Any]]:
    with get_db() as conn:
        row = conn.execute(
            "SELECT id, username FROM admins WHERE username = ? AND password_hash = ?", 
            (username.strip(), password.strip())
        ).fetchone()
        return dict(row) if row else None


# Auto-initialize DB tables on module load
init_db()
