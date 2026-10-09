from .database import get_db


def init_db():
    """
    Initializes SQLite database tables, indexes, and administrator schemas.
    All password-based authentication has been removed in favor of Google OAuth verification.
    """
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. Admins Table (Google OAuth based)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admins (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                full_name TEXT,
                role TEXT DEFAULT 'admin',
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # Migration check for existing admins table columns
        cursor.execute("PRAGMA table_info(admins);")
        admin_cols = [r["name"] for r in cursor.fetchall()]
        if "email" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN email TEXT;")
        if "full_name" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN full_name TEXT;")
        if "role" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN role TEXT DEFAULT 'admin';")
        if "is_active" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN is_active INTEGER DEFAULT 1;")
        if "created_at" not in admin_cols:
            cursor.execute("ALTER TABLE admins ADD COLUMN created_at DATETIME;")

        # Purge legacy password-only records with no Google email
        cursor.execute("DELETE FROM admins WHERE email IS NULL OR TRIM(email) = '';")

        # 2. Admin Access Request Tickets Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_requests (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                name TEXT NOT NULL,
                department TEXT,
                reason TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                reviewed_at DATETIME
            );
        """)

        # 3. Campuses Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS campuses (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL UNIQUE,
                code TEXT NOT NULL UNIQUE,
                location TEXT,
                description TEXT,
                is_active INTEGER NOT NULL DEFAULT 1,
                is_voting_active INTEGER NOT NULL DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # Migration check for existing campuses table columns
        cursor.execute("PRAGMA table_info(campuses);")
        campus_cols = [r["name"] for r in cursor.fetchall()]
        if "is_voting_active" not in campus_cols:
            cursor.execute("ALTER TABLE campuses ADD COLUMN is_voting_active INTEGER NOT NULL DEFAULT 1;")

        # 4. Students Table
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

        # 5. Clubs Table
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

        # 6. Candidates Table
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

        # 7. Votes Table (Stores vote participation and candidate reference for vote bank management, while audit logs omit candidate info)
        cursor.execute("PRAGMA table_info(votes);")
        vote_table_info = cursor.fetchall()
        
        if not vote_table_info:
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS votes (
                    id TEXT PRIMARY KEY,
                    student_id TEXT NOT NULL,
                    club_id TEXT NOT NULL,
                    candidate_id TEXT,
                    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                    FOREIGN KEY (student_id) REFERENCES students(enrollment_id) ON DELETE RESTRICT,
                    FOREIGN KEY (club_id) REFERENCES clubs(id) ON DELETE RESTRICT,
                    FOREIGN KEY (candidate_id) REFERENCES candidates(id) ON DELETE SET NULL
                );
            """)
        else:
            vote_cols = [r["name"] for r in vote_table_info]
            if "club_id" not in vote_cols:
                cursor.execute("ALTER TABLE votes ADD COLUMN club_id TEXT;")
            if "candidate_id" not in vote_cols:
                cursor.execute("ALTER TABLE votes ADD COLUMN candidate_id TEXT;")

        # Indexes
        try:
            cursor.execute("DROP TRIGGER IF EXISTS trigger_enforce_one_vote_per_club;")
        except Exception:
            pass
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_candidates_club ON candidates(club_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_student ON votes(student_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_club ON votes(club_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_candidate ON votes(candidate_id);")
        cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_student_club ON votes(student_id, club_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_students_campus ON students(campus);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_clubs_campus ON clubs(campus);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_campuses_name ON campuses(name);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_admin_requests_email ON admin_requests(email);")

        conn.commit()

        # Seed default data on fresh deployments (e.g. Render / Cloud)
        seed_initial_data(conn)

        # Auto-reconcile and heal candidate vote banks with real immutable votes audit table
        cursor.execute("""
            UPDATE candidates
            SET votes_count = COALESCE((
                SELECT COUNT(*) FROM votes v WHERE v.candidate_id = candidates.id
            ), 0);
        """)

        conn.commit()


def seed_initial_data(conn):
    """
    Automatically populates default campuses, clubs, students, admins, and candidates
    if the database is initialized fresh on a new cloud deployment (e.g. Render).
    """
    import os
    import json
    cursor = conn.cursor()

    seed_file = os.path.join(os.path.dirname(__file__), "initial_seed.json")
    if not os.path.exists(seed_file):
        return

    try:
        with open(seed_file, "r") as f:
            seed_data = json.load(f)

        # 1. Admins
        cursor.execute("SELECT COUNT(*) AS count FROM admins")
        if cursor.fetchone()["count"] == 0 and "admins" in seed_data:
            for a in seed_data["admins"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO admins (id, email, full_name, role, is_active)
                    VALUES (?, ?, ?, ?, ?)
                """, (a["id"], a["email"], a.get("full_name"), a.get("role", "admin"), a.get("is_active", 1)))

        # 2. Campuses
        cursor.execute("SELECT COUNT(*) AS count FROM campuses")
        if cursor.fetchone()["count"] == 0 and "campuses" in seed_data:
            for c in seed_data["campuses"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO campuses (id, name, code, location, description, is_active, is_voting_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (c["id"], c["name"], c["code"], c.get("location"), c.get("description"), c.get("is_active", 1), c.get("is_voting_active", 1)))

        # 3. Clubs
        cursor.execute("SELECT COUNT(*) AS count FROM clubs")
        if cursor.fetchone()["count"] == 0 and "clubs" in seed_data:
            for cl in seed_data["clubs"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO clubs (id, name, campus, description, is_active)
                    VALUES (?, ?, ?, ?, ?)
                """, (cl["id"], cl["name"], cl["campus"], cl.get("description"), cl.get("is_active", 1)))

        # 4. Students
        cursor.execute("SELECT COUNT(*) AS count FROM students")
        if cursor.fetchone()["count"] == 0 and "students" in seed_data:
            for s in seed_data["students"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO students (enrollment_id, name, email, department, campus)
                    VALUES (?, ?, ?, ?, ?)
                """, (s["enrollment_id"], s["name"], s["email"], s.get("department"), s["campus"]))

        # 5. Candidates
        cursor.execute("SELECT COUNT(*) AS count FROM candidates")
        if cursor.fetchone()["count"] == 0 and "candidates" in seed_data:
            for cand in seed_data["candidates"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO candidates (id, student_id, club_id, votes_count)
                    VALUES (?, ?, ?, ?)
                """, (cand["id"], cand["student_id"], cand["club_id"], 0))

        conn.commit()
    except Exception as e:
        print(f"Warning: Initial seeding encountered an error: {e}")
