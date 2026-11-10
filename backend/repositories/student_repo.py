from typing import Optional, List, Dict, Any
from core.database import get_db
from repositories.campus_repo import normalize_campus_name


def get_students(campus: Optional[str] = None) -> List[Dict[str, Any]]:
    """
    Fetch registered students, optionally filtered by campus.
    """
    with get_db() as conn:
        if campus:
            rows = conn.execute(
                "SELECT * FROM students WHERE LOWER(campus) = LOWER(?) ORDER BY name ASC", 
                (campus.strip(),)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM students ORDER BY name ASC").fetchall()
        return [dict(row) for row in rows]


def get_student_by_id(enrollment_id: str) -> Optional[Dict[str, Any]]:
    """
    Find student by case-insensitive enrollment ID.
    """
    if not enrollment_id:
        return None
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM students WHERE LOWER(enrollment_id) = LOWER(?)", 
            (enrollment_id.strip(),)
        ).fetchone()
        return dict(row) if row else None


def get_student_by_email(email: str) -> Optional[Dict[str, Any]]:
    """
    Find student by email, enrollment ID, or normalized email username matching.
    """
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
                    if db_d == domain and db_norm_u == norm_uname:
                        return dict(r)

        return None


def get_student_by_email_or_id(identifier: str) -> Optional[Dict[str, Any]]:
    """
    Unified lookup by either email or enrollment ID.
    """
    return get_student_by_email(identifier)


def add_student(enrollment_id: str, name: str, email: Optional[str] = None, 
                department: Optional[str] = None, campus: str = "Bengaluru Campus") -> Dict[str, Any]:
    """
    Add or update a student record with normalized campus.
    """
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


def _normalize_campus_cached(raw_campus: str, db_campuses: List[Dict[str, Any]], cache: Dict[str, str], default_campus: str = "Bengaluru Campus") -> str:
    if not raw_campus:
        return default_campus
    key = raw_campus.strip().lower()
    if key in cache:
        return cache[key]

    raw_clean = key.replace("campus", "").replace("center", "").strip()
    for c in db_campuses:
        c_name = c["name"]
        c_clean = c_name.lower().replace("campus", "").replace("center", "").strip()
        c_code = (c.get("code") or "").lower()
        if key == c_name.lower() or key == c_code:
            cache[key] = c_name
            return c_name
        if raw_clean and (raw_clean == c_clean or raw_clean in c_clean or c_clean in raw_clean):
            cache[key] = c_name
            return c_name

    resolved = None
    if "bengaluru" in key or "bangalore" in key or key == "blr":
        resolved = "Bengaluru Campus"
    elif "noida" in key or key == "noi":
        resolved = "Noida Campus"
    elif "lucknow" in key or key == "lko":
        resolved = "Lucknow Campus"
    elif "pune" in key or key == "pun":
        resolved = "Pune Campus"
    elif "patna" in key or key in ("pat", "pta"):
        resolved = "Patna Campus"
    elif "delhi" in key or key in ("dli", "del"):
        resolved = "Delhi Campus"
    elif "indore" in key or key == "ind":
        resolved = "Indore Campus"
    elif not key.endswith("campus"):
        resolved = f"{raw_campus.strip()} Campus"
    else:
        resolved = raw_campus.strip()

    cache[key] = resolved
    return resolved


def bulk_add_students(students_data: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Bulk insert or update thousands of students in fast chunked multi-row upserts (250 rows/statement)
    using a single pooled DB connection and cached campus lookup.
    """
    successful = 0
    errors = []
    chunk_size = 250

    with get_db() as conn:
        campus_rows = [dict(r) for r in conn.execute("SELECT name, code FROM campuses").fetchall()]
        campus_cache: Dict[str, str] = {}

        # Deduplicate in-memory by enrollment_id (latest wins) so multi-row ON CONFLICT never collides
        deduped_by_id: Dict[str, tuple] = {}
        for idx, item in enumerate(students_data, 1):
            enrollment_id = str(item.get("enrollment_id") or item.get("Enrollment ID") or "").strip()
            name = str(item.get("name") or item.get("Name") or "").strip()
            email = str(item.get("email") or item.get("Student Campus email") or item.get("Email") or "").strip() or None
            department = str(item.get("department") or item.get("School") or item.get("Department") or "").strip() or None
            raw_campus = str(item.get("campus") or item.get("Center") or item.get("Campus") or "").strip()

            if not enrollment_id or not name:
                errors.append(f"Row {idx}: Missing Enrollment ID or Name.")
                continue

            campus = _normalize_campus_cached(raw_campus, campus_rows, campus_cache)
            deduped_by_id[enrollment_id.lower()] = (idx, enrollment_id, name, email, department, campus)

        valid_rows = list(deduped_by_id.values())

        for start in range(0, len(valid_rows), chunk_size):
            chunk = valid_rows[start:start + chunk_size]
            placeholders = ", ".join(["(?, ?, ?, ?, ?)"] * len(chunk))
            flat_params = []
            for _, enrollment_id, name, email, department, campus in chunk:
                flat_params.extend([enrollment_id, name, email, department, campus])

            upsert_tail = """
                ON CONFLICT(enrollment_id) DO UPDATE SET
                    name = excluded.name,
                    email = excluded.email,
                    department = excluded.department,
                    campus = excluded.campus
            """
            try:
                conn.execute("SAVEPOINT bulk_chunk_sp;")
                conn.execute(f"""
                    INSERT INTO students (enrollment_id, name, email, department, campus)
                    VALUES {placeholders}
                    {upsert_tail}
                """, flat_params)
                conn.execute("RELEASE SAVEPOINT bulk_chunk_sp;")
                successful += len(chunk)
            except Exception:
                # Fallback to per-row savepoint only for the failing chunk so valid rows still commit
                conn.execute("ROLLBACK TO SAVEPOINT bulk_chunk_sp;")
                conn.execute("RELEASE SAVEPOINT bulk_chunk_sp;")
                for idx, enrollment_id, name, email, department, campus in chunk:
                    try:
                        conn.execute("SAVEPOINT bulk_row_sp;")
                        conn.execute("""
                            INSERT INTO students (enrollment_id, name, email, department, campus)
                            VALUES (?, ?, ?, ?, ?)
                            ON CONFLICT(enrollment_id) DO UPDATE SET
                                name = excluded.name,
                                email = excluded.email,
                                department = excluded.department,
                                campus = excluded.campus
                        """, (enrollment_id, name, email, department, campus))
                        conn.execute("RELEASE SAVEPOINT bulk_row_sp;")
                        successful += 1
                    except Exception as row_err:
                        conn.execute("ROLLBACK TO SAVEPOINT bulk_row_sp;")
                        conn.execute("RELEASE SAVEPOINT bulk_row_sp;")
                        errors.append(f"Row {idx} ({enrollment_id}): {str(row_err)}")

        conn.commit()

    return {
        "total_processed": len(students_data),
        "successful_records": successful,
        "errors": errors
    }


def delete_student(enrollment_id: str) -> bool:
    """
    Delete a student and any candidate entries associated with them.
    """
    with get_db() as conn:
        cursor = conn.cursor()
        cursor.execute("DELETE FROM candidates WHERE student_id = ?", (enrollment_id.strip(),))
        cursor.execute("DELETE FROM students WHERE enrollment_id = ?", (enrollment_id.strip(),))
        conn.commit()
        return cursor.rowcount > 0


def clear_all_students(campus: Optional[str] = None) -> int:
    """
    Deletes students and linked candidates.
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
