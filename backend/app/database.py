import os
import sqlite3
from contextlib import contextmanager
from app.config import settings


def get_schema_sql():
    """Load relational DDL statements from schema.sql."""
    schema_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "schema.sql")
    with open(schema_path, "r", encoding="utf-8") as f:
        return f.read()


def init_db():
    """Initialize SQLite tables, WAL mode, and indexes."""
    conn = sqlite3.connect(settings.SQLITE_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.executescript(get_schema_sql())
    conn.commit()
    conn.close()


@contextmanager
def get_db():
    """Yield a transactional SQLite connection with foreign-key enforcement."""
    conn = sqlite3.connect(settings.SQLITE_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
