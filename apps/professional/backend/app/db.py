"""Thin DB-API layer for SQLite (local/tests) and PostgreSQL (production) with SQL-file migrations."""
from __future__ import annotations

import pathlib
import sqlite3
from contextlib import contextmanager
from decimal import Decimal

MIGRATIONS = pathlib.Path(__file__).resolve().parents[1] / 'migrations'


def _norm(v):
    if isinstance(v, Decimal):
        f = float(v)
        return int(f) if f.is_integer() else f
    return v


class Session:
    def __init__(self, conn, kind):
        self.conn, self.kind = conn, kind

    def execute(self, sql: str, params=()):
        if self.kind == 'postgres':
            sql = sql.replace('?', '%s')
        return self.conn.execute(sql, tuple(params))

    def all(self, sql, params=()):
        return [{k: _norm(v) for k, v in dict(r).items()} for r in self.execute(sql, params).fetchall()]

    def one(self, sql, params=()):
        rows = self.all(sql, params)
        return rows[0] if rows else None


class Database:
    def __init__(self, url: str):
        self.url = url
        if url.startswith('sqlite:///'):
            self.kind, self.path = 'sqlite', url[len('sqlite:///'):]
        elif url.startswith(('postgresql://', 'postgres://')):
            self.kind = 'postgres'
        else:
            raise ValueError('DATABASE_URL must start with sqlite:/// or postgresql://')

    def _connect(self):
        if self.kind == 'sqlite':
            conn = sqlite3.connect(self.path, timeout=30, isolation_level=None, check_same_thread=False)
            conn.row_factory = sqlite3.Row
            conn.execute('PRAGMA journal_mode=WAL')
            return conn
        import psycopg  # installed via requirements.txt (psycopg[binary])
        from psycopg.rows import dict_row
        return psycopg.connect(self.url, row_factory=dict_row)

    @contextmanager
    def session(self, write: bool = False):
        conn = self._connect()
        try:
            if self.kind == 'sqlite':
                conn.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
            yield Session(conn, self.kind)
            conn.commit() if self.kind == 'postgres' else conn.execute('COMMIT')
        except Exception:
            try:
                conn.rollback() if self.kind == 'postgres' else conn.execute('ROLLBACK')
            except Exception:
                pass
            raise
        finally:
            conn.close()

    def migrate(self):
        conn = self._connect()
        try:
            if self.kind == 'postgres':
                # Keep the history lookup outside the per-file transactions.
                # Otherwise psycopg opens an outer transaction that close() rolls back.
                conn.autocommit = True
            conn.execute('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT)')
            done = {r['version'] if isinstance(r, dict) else r[0] for r in conn.execute('SELECT version FROM schema_migrations').fetchall()}
            for f in sorted(MIGRATIONS.glob('*.sql')):
                if f.name in done:
                    continue
                sql = f.read_text(encoding='utf-8')
                if self.kind == 'sqlite':
                    conn.executescript('BEGIN;' + sql + ";INSERT INTO schema_migrations VALUES ('" + f.name + "', datetime('now'));COMMIT;")
                else:
                    with conn.transaction():
                        for stmt in sql.split(';'):
                            body = '\n'.join(l for l in stmt.splitlines() if not l.strip().startswith('--')).strip()
                            if body:
                                conn.execute(body)
                        conn.execute('INSERT INTO schema_migrations VALUES (%s, now()::text)', (f.name,))
        finally:
            conn.close()
