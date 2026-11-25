import os
import re
import time
import sqlite3
import threading
from typing import Any, List, Optional
from config import DB_PATH

DATABASE_URL = os.getenv("DATABASE_URL")
IS_POSTGRES = bool(DATABASE_URL and DATABASE_URL.strip().startswith(("postgres://", "postgresql://")))

try:
    import psycopg2
    import psycopg2.extras
    import psycopg2.pool
except ImportError:
    psycopg2 = None

_POSTGRES_POOL = None
_CONN_LAST_USED = {}
_IDLE_PING_SECONDS = 30.0
_POOL_MAXCONN = 25
_POOL_WAIT_TIMEOUT = 15.0
_POOL_SEMAPHORE = threading.BoundedSemaphore(_POOL_MAXCONN)


def get_postgres_pool(db_url: str):
    global _POSTGRES_POOL
    if _POSTGRES_POOL is None:
        _POSTGRES_POOL = psycopg2.pool.ThreadedConnectionPool(
            minconn=1,
            maxconn=_POOL_MAXCONN,
            dsn=db_url,
            connect_timeout=10
        )
    return _POSTGRES_POOL


class PostgresRow(dict):
    """
    Dict-like wrapper for PostgreSQL rows supporting both key and index access.
    """
    def __init__(self, data: dict, keys: list):
        super().__init__(data)
        self._keys = keys
        self._values = [data.get(k) for k in keys]

    def __getitem__(self, item):
        if isinstance(item, int):
            return self._values[item]
        return super().__getitem__(item)


class PostgresCursor:
    def __init__(self, cursor, conn_wrapper=None):
        self._cursor = cursor
        self._conn_wrapper = conn_wrapper

    @property
    def rowcount(self) -> int:
        return self._cursor.rowcount

    def execute(self, sql: str, params: Optional[Any] = None):
        adapted_sql = adapt_sql_for_postgres(sql)
        if not adapted_sql or adapted_sql.strip() == "":
            return self
        try:
            if params is not None:
                if isinstance(params, (list, tuple)):
                    self._cursor.execute(adapted_sql, params)
                else:
                    self._cursor.execute(adapted_sql, (params,))
            else:
                self._cursor.execute(adapted_sql)
        except Exception as e:
            if self._conn_wrapper:
                self._conn_wrapper.rollback()
            raise e
        return self

    def executemany(self, sql: str, seq_of_params: List[Any]):
        adapted_sql = adapt_sql_for_postgres(sql)
        if not adapted_sql or adapted_sql.strip() == "":
            return self
        try:
            self._cursor.executemany(adapted_sql, seq_of_params)
        except Exception as e:
            if self._conn_wrapper:
                self._conn_wrapper.rollback()
            raise e
        return self

    def fetchone(self) -> Optional[PostgresRow]:
        try:
            row = self._cursor.fetchone()
        except Exception:
            return None
        if not row:
            return None
        if isinstance(row, dict):
            return PostgresRow(row, list(row.keys()))
        return row

    def fetchall(self) -> List[PostgresRow]:
        try:
            rows = self._cursor.fetchall()
        except Exception:
            return []
        if not rows:
            return []
        if isinstance(rows[0], dict):
            return [PostgresRow(r, list(r.keys())) for r in rows]
        return rows

    def close(self):
        try:
            self._cursor.close()
        except Exception:
            pass


class PostgresConnection:
    """
    Wrapper around a psycopg2 connection providing an SQLite-compatible interface.
    Reuses connections via ThreadedConnectionPool and releases semaphore permits on close.
    """
    def __init__(self, conn, pool=None, semaphore=None):
        self._conn = conn
        self._pool = pool
        self._semaphore = semaphore
        self._is_closed = False

    def cursor(self) -> PostgresCursor:
        return PostgresCursor(self._conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor), conn_wrapper=self)

    def execute(self, sql: str, params: Optional[Any] = None) -> PostgresCursor:
        cur = self.cursor()
        cur.execute(sql, params)
        return cur

    def executemany(self, sql: str, seq_of_params: List[Any]) -> PostgresCursor:
        cur = self.cursor()
        cur.executemany(sql, seq_of_params)
        return cur

    def commit(self):
        try:
            self._conn.commit()
        except Exception:
            pass

    def rollback(self):
        try:
            self._conn.rollback()
        except Exception:
            pass

    def close(self):
        if not self._is_closed:
            self._is_closed = True
            is_dead = bool(getattr(self._conn, "closed", 0))
            if is_dead:
                _CONN_LAST_USED.pop(id(self._conn), None)
            else:
                _CONN_LAST_USED[id(self._conn)] = time.monotonic()
            try:
                if self._pool:
                    try:
                        self._pool.putconn(self._conn, close=is_dead)
                    except Exception:
                        pass
                else:
                    try:
                        self._conn.close()
                    except Exception:
                        pass
            finally:
                if self._semaphore is not None:
                    try:
                        self._semaphore.release()
                    except Exception:
                        pass

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc_val, exc_tb):
        if exc_type:
            self.rollback()
        else:
            self.commit()
        self.close()


def adapt_sql_for_postgres(sql: str) -> str:
    """
    Translates SQLite SQL quirks to PostgreSQL compatible syntax.
    """
    clean = sql.strip()

    # Skip PRAGMA statements in PostgreSQL
    if clean.upper().startswith("PRAGMA"):
        return "SELECT 1 AS pragma_noop"

    # SQLite DROP TRIGGER IF EXISTS trigger_name; -> in Postgres noop
    if clean.upper().startswith("DROP TRIGGER"):
        return "SELECT 1 AS trigger_noop"

    # Convert ? placeholders to %s for psycopg2
    adapted = clean.replace("?", "%s")

    # Adapt INSERT OR IGNORE INTO to INSERT INTO ... ON CONFLICT DO NOTHING
    if re.search(r"\bINSERT\s+OR\s+IGNORE\s+INTO\b", adapted, re.IGNORECASE):
        adapted = re.sub(r"\bINSERT\s+OR\s+IGNORE\s+INTO\b", "INSERT INTO", adapted, flags=re.IGNORECASE)
        if "ON CONFLICT" not in adapted.upper():
            adapted = adapted.rstrip("; ") + " ON CONFLICT DO NOTHING"

    # Adapt SQLite MAX(0, expr) in updates to GREATEST(0, expr)
    adapted = re.sub(r"\bMAX\s*\(\s*0\s*,\s*([^)]+)\)", r"GREATEST(0, \1)", adapted, flags=re.IGNORECASE)

    return adapted


def get_db():
    """
    Returns a unified database connection:
    - If DATABASE_URL is set: waits cleanly on a bounded semaphore queue and leases a pooled PostgreSQL connection.
      Never falls back silently to local SQLite when DATABASE_URL is configured.
    - Otherwise: uses local SQLite database with WAL mode and busy timeout.
    """
    current_db_url = os.getenv("DATABASE_URL")
    if current_db_url and current_db_url.strip().startswith(("postgres://", "postgresql://")):
        db_url = current_db_url.strip()
        if db_url.startswith("postgres://"):
            db_url = db_url.replace("postgres://", "postgresql://", 1)

        if not _POOL_SEMAPHORE.acquire(timeout=_POOL_WAIT_TIMEOUT):
            raise RuntimeError("Database connection queue is busy — please retry in a moment.")

        raw_conn = None
        pool = None
        try:
            pool = get_postgres_pool(db_url)
            raw_conn = pool.getconn()
            now = time.monotonic()
            last_used = _CONN_LAST_USED.get(id(raw_conn), 0.0)
            is_closed = bool(getattr(raw_conn, "closed", 0))
            # Only ping if closed or idle beyond threshold (avoids doubling RTT on every query)
            if is_closed or (now - last_used) > _IDLE_PING_SECONDS:
                try:
                    if is_closed:
                        raise RuntimeError("Closed pooled connection")
                    with raw_conn.cursor() as ping_cur:
                        ping_cur.execute("SELECT 1")
                    raw_conn.rollback()
                except Exception:
                    _CONN_LAST_USED.pop(id(raw_conn), None)
                    try:
                        pool.putconn(raw_conn, close=True)
                    except Exception:
                        pass
                    raw_conn = pool.getconn()
            _CONN_LAST_USED[id(raw_conn)] = now
            return PostgresConnection(raw_conn, pool=pool, semaphore=_POOL_SEMAPHORE)
        except Exception:
            if raw_conn is not None and pool is not None:
                _CONN_LAST_USED.pop(id(raw_conn), None)
                try:
                    pool.putconn(raw_conn, close=True)
                except Exception:
                    pass
            try:
                _POOL_SEMAPHORE.release()
            except Exception:
                pass
            raise

    # SQLite fallback (local development only)
    conn = sqlite3.connect(DB_PATH, timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 15000;")
    return conn
