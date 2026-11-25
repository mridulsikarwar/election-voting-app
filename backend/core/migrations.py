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

        # 8. App Settings Table (shared config such as persistent auth signing secret)
        cursor.execute("""
            CREATE TABLE IF NOT EXISTS app_settings (
                setting_key TEXT PRIMARY KEY,
                setting_value TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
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

        # Ensure primary operator account has superadmin role if still at default 'admin'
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
