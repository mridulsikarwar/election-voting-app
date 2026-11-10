from .database import get_db, IS_POSTGRES


def init_db():
    """
    Initializes database tables, indexes, and administrator schemas.
    Supports both Render PostgreSQL and local SQLite seamlessly.
    """
    with get_db() as conn:
        cursor = conn.cursor()
        
        # 1. Admins Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admins (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                full_name TEXT,
                role TEXT DEFAULT 'admin',
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 2. Admin Access Request Tickets Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS admin_requests (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                name TEXT NOT NULL,
                department TEXT,
                reason TEXT,
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                reviewed_at TIMESTAMP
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
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 4. Students Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS students (
                enrollment_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE,
                department TEXT,
                campus TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 6. Candidates Table
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS candidates (
                id TEXT PRIMARY KEY,
                student_id TEXT NOT NULL UNIQUE,
                club_id TEXT NOT NULL,
                position TEXT NOT NULL DEFAULT 'President',
                votes_count INTEGER NOT NULL DEFAULT 0,
                image_url TEXT,
                manifesto TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # 7. Votes Table (Participation Ledger only — candidate_id omitted for ballot secrecy)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS votes (
                id TEXT PRIMARY KEY,
                student_id TEXT NOT NULL,
                club_id TEXT NOT NULL,
                position TEXT NOT NULL DEFAULT 'President',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        """)

        # Schema migrations for both PostgreSQL and SQLite
        if IS_POSTGRES:
            try:
                cursor.execute("ALTER TABLE candidates ADD COLUMN IF NOT EXISTS position TEXT DEFAULT 'President';")
                cursor.execute("ALTER TABLE candidates ADD COLUMN IF NOT EXISTS image_url TEXT;")
                cursor.execute("ALTER TABLE candidates ADD COLUMN IF NOT EXISTS manifesto TEXT;")
            except Exception:
                pass
            try:
                cursor.execute("ALTER TABLE votes ADD COLUMN IF NOT EXISTS position TEXT DEFAULT 'President';")
            except Exception:
                pass
            try:
                cursor.execute("DROP INDEX IF EXISTS idx_votes_student_club;")
                cursor.execute("DROP INDEX IF EXISTS idx_votes_candidate;")
            except Exception:
                pass
            # One-time migration: preserve candidate tallies then drop votes.candidate_id for ballot secrecy
            try:
                cursor.execute("""
                    SELECT 1 FROM information_schema.columns
                    WHERE table_name = 'votes' AND column_name = 'candidate_id';
                """)
                if cursor.fetchone():
                    cursor.execute("""
                        UPDATE votes
                        SET position = COALESCE(
                            (SELECT c.position FROM candidates c WHERE c.id = votes.candidate_id),
                            'President'
                        )
                        WHERE position IS NULL OR position = '';
                    """)
                    cursor.execute("""
                        UPDATE candidates
                        SET votes_count = COALESCE((
                            SELECT COUNT(*) FROM votes v WHERE v.candidate_id = candidates.id
                        ), votes_count);
                    """)
                    cursor.execute("ALTER TABLE votes DROP COLUMN IF EXISTS candidate_id;")
            except Exception:
                pass
        else:
            try:
                cursor.execute("PRAGMA table_info(admins);")
                admin_cols = [r[1] if isinstance(r, (list, tuple)) else r["name"] for r in cursor.fetchall()]
                if "email" not in admin_cols:
                    cursor.execute("ALTER TABLE admins ADD COLUMN email TEXT;")
            except Exception:
                pass

            try:
                cursor.execute("PRAGMA table_info(candidates);")
                cand_cols = [r[1] if isinstance(r, (list, tuple)) else r["name"] for r in cursor.fetchall()]
                if "position" not in cand_cols:
                    cursor.execute("ALTER TABLE candidates ADD COLUMN position TEXT DEFAULT 'President';")
                if "image_url" not in cand_cols:
                    cursor.execute("ALTER TABLE candidates ADD COLUMN image_url TEXT;")
                if "manifesto" not in cand_cols:
                    cursor.execute("ALTER TABLE candidates ADD COLUMN manifesto TEXT;")
            except Exception:
                pass

            try:
                cursor.execute("DROP TRIGGER IF EXISTS trigger_enforce_one_vote_per_club;")
            except Exception:
                pass

            try:
                cursor.execute("DROP INDEX IF EXISTS idx_votes_student_club;")
                cursor.execute("DROP INDEX IF EXISTS idx_votes_candidate;")
            except Exception:
                pass

            try:
                cursor.execute("PRAGMA table_info(votes);")
                vote_cols = [r[1] if isinstance(r, (list, tuple)) else r["name"] for r in cursor.fetchall()]
                if "position" not in vote_cols:
                    cursor.execute("ALTER TABLE votes ADD COLUMN position TEXT DEFAULT 'President';")
                # One-time migration: preserve candidate tallies then drop votes.candidate_id for ballot secrecy
                if "candidate_id" in vote_cols:
                    cursor.execute("""
                        UPDATE votes
                        SET position = COALESCE(
                            (SELECT c.position FROM candidates c WHERE c.id = votes.candidate_id),
                            'President'
                        )
                        WHERE position IS NULL OR position = '';
                    """)
                    cursor.execute("""
                        UPDATE candidates
                        SET votes_count = COALESCE((
                            SELECT COUNT(*) FROM votes v WHERE v.candidate_id = candidates.id
                        ), votes_count);
                    """)
                    try:
                        cursor.execute("ALTER TABLE votes DROP COLUMN candidate_id;")
                    except Exception:
                        cursor.execute("""
                            CREATE TABLE votes_secret_tmp (
                                id TEXT PRIMARY KEY,
                                student_id TEXT NOT NULL,
                                club_id TEXT NOT NULL,
                                position TEXT NOT NULL DEFAULT 'President',
                                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                            );
                        """)
                        cursor.execute("""
                            INSERT INTO votes_secret_tmp (id, student_id, club_id, position, created_at)
                            SELECT id, student_id, club_id, COALESCE(position, 'President'), created_at FROM votes;
                        """)
                        cursor.execute("DROP TABLE votes;")
                        cursor.execute("ALTER TABLE votes_secret_tmp RENAME TO votes;")
            except Exception:
                pass

        # Backfill any null positions on existing data
        try:
            cursor.execute("UPDATE candidates SET position = 'President' WHERE position IS NULL OR position = '';")
            cursor.execute("UPDATE votes SET position = 'President' WHERE position IS NULL OR position = '';")
        except Exception:
            pass

        # Indexes
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_candidates_club ON candidates(club_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_candidates_position ON candidates(position);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_student ON votes(student_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_club ON votes(club_id);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_votes_position ON votes(position);")
        cursor.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_votes_student_club_position ON votes(student_id, club_id, position);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_students_campus ON students(campus);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_clubs_campus ON clubs(campus);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_campuses_name ON campuses(name);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);")
        cursor.execute("CREATE INDEX IF NOT EXISTS idx_admin_requests_email ON admin_requests(email);")

        conn.commit()

        # Seed default data on fresh deployments (e.g. Render / Cloud)
        seed_initial_data(conn)

        # Upgrade primary operator account to superadmin if still at default 'admin' role
        try:
            cursor.execute("""
                UPDATE admins
                SET role = 'superadmin', is_active = 1
                WHERE LOWER(email) = 'mridul.sikarwar.sot25@pwioi.com'
                  AND LOWER(COALESCE(role, 'admin')) = 'admin';
            """)
        except Exception:
            pass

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
        # Only seed when the entire database is brand new (both campuses and admins are empty).
        # Never re-seed if an admin intentionally cleared students or candidates.
        cursor.execute("SELECT COUNT(*) AS count FROM campuses")
        campuses_count = cursor.fetchone()["count"]
        cursor.execute("SELECT COUNT(*) AS count FROM admins")
        admins_count = cursor.fetchone()["count"]
        if campuses_count > 0 or admins_count > 0:
            return

        with open(seed_file, "r") as f:
            seed_data = json.load(f)

        # 1. Admins
        if "admins" in seed_data:
            for a in seed_data["admins"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO admins (id, email, full_name, role, is_active)
                    VALUES (?, ?, ?, ?, ?)
                """, (a["id"], a["email"], a.get("full_name"), a.get("role", "admin"), a.get("is_active", 1)))

        # 2. Campuses
        if "campuses" in seed_data:
            for c in seed_data["campuses"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO campuses (id, name, code, location, description, is_active, is_voting_active)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                """, (c["id"], c["name"], c["code"], c.get("location"), c.get("description"), c.get("is_active", 1), c.get("is_voting_active", 1)))

        # 3. Clubs
        if "clubs" in seed_data:
            for cl in seed_data["clubs"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO clubs (id, name, campus, description, is_active)
                    VALUES (?, ?, ?, ?, ?)
                """, (cl["id"], cl["name"], cl["campus"], cl.get("description"), cl.get("is_active", 1)))

        # 4. Students
        if "students" in seed_data:
            for s in seed_data["students"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO students (enrollment_id, name, email, department, campus)
                    VALUES (?, ?, ?, ?, ?)
                """, (s["enrollment_id"], s["name"], s["email"], s.get("department"), s["campus"]))

        # 5. Candidates
        if "candidates" in seed_data:
            for cand in seed_data["candidates"]:
                cursor.execute("""
                    INSERT OR IGNORE INTO candidates (id, student_id, club_id, position, votes_count)
                    VALUES (?, ?, ?, ?, ?)
                """, (cand["id"], cand["student_id"], cand["club_id"], cand.get("position", "President"), 0))

        conn.commit()
    except Exception as e:
        print(f"Warning: Initial seeding encountered an error: {e}")
