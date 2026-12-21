"""Verify migration boundaries using a new connection for each observation."""
import os

import pytest

from app import db


def test_migrations_persist_and_failed_file_rolls_back(tmp_path, monkeypatch):
    monkeypatch.setattr(db, 'MIGRATIONS', tmp_path)
    database = db.Database(os.environ['DATABASE_URL'])
    first = tmp_path / 'test_001.sql'
    first.write_text('CREATE TABLE migration_probe (id INTEGER PRIMARY KEY);')
    database.migrate()
    database.migrate()  # Replaying the CREATE would fail if the history was lost.
    with database.session() as session:
        assert session.one('SELECT version FROM schema_migrations WHERE version = ?', [first.name])
        assert session.all('SELECT id FROM migration_probe') == []

    second = tmp_path / 'test_002.sql'
    second.write_text('INSERT INTO migration_probe VALUES (1); INSERT INTO migration_probe VALUES (1);')
    if database.kind == 'postgres':
        from psycopg.errors import UniqueViolation as DuplicateKey
    else:
        from sqlite3 import IntegrityError as DuplicateKey
    with pytest.raises(DuplicateKey):
        database.migrate()
    with database.session() as session:
        assert session.all('SELECT id FROM migration_probe') == []
        assert not session.one('SELECT version FROM schema_migrations WHERE version = ?', [second.name])
    with database.session(write=True) as session:
        session.execute('DROP TABLE migration_probe')
        session.execute('DELETE FROM schema_migrations WHERE version = ?', [first.name])
