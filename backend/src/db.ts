import { DatabaseSync } from "node:sqlite";

const VERSION = 2;

/** One file on disk, so charges survive a server restart. Move to PostgreSQL before running more than one server. */
export function openDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  // Version 1 held only pretend charges, so it is replaced instead of converted.
  if ((db.prepare("PRAGMA user_version").get() as { user_version: number }).user_version < VERSION) {
    for (const t of ["session_events", "sessions", "devices", "test_payments", "test_charges"]) db.exec(`DROP TABLE IF EXISTS ${t}`);
  }
  db.exec(`
    PRAGMA user_version = ${VERSION};
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;

    CREATE TABLE IF NOT EXISTS operators (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('pending','sandbox','live','suspended')),
      commission_bp INTEGER NOT NULL DEFAULT 0 CHECK (commission_bp BETWEEN 0 AND 5000), created_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('driver','operator','admin')),
      phone TEXT UNIQUE, email TEXT UNIQUE, password TEXT, operator_id TEXT REFERENCES operators(id), created_at INTEGER NOT NULL, deleted_at INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS logins (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL) STRICT;
    CREATE TABLE IF NOT EXISTS codes (
      phone TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL, sent_at INTEGER NOT NULL, day INTEGER NOT NULL, sent_today INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, user_id TEXT REFERENCES users(id), created_at INTEGER NOT NULL
    ) STRICT;

    -- How we reach each network, and the token it uses to reach us.
    CREATE TABLE IF NOT EXISTS connections (
      operator_id TEXT PRIMARY KEY REFERENCES operators(id), versions_url TEXT NOT NULL, token_box TEXT NOT NULL, result TEXT, ok INTEGER, tested_at INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS inbound_tokens (operator_id TEXT PRIMARY KEY REFERENCES operators(id), token_hash TEXT NOT NULL UNIQUE) STRICT;

    CREATE TABLE IF NOT EXISTS settlements (
      id TEXT PRIMARY KEY, operator_id TEXT NOT NULL REFERENCES operators(id), test INTEGER NOT NULL, charges INTEGER NOT NULL, wh INTEGER NOT NULL,
      energy_paise INTEGER NOT NULL, gst_paise INTEGER NOT NULL, commission_paise INTEGER NOT NULL, payable_paise INTEGER NOT NULL,
      created_at INTEGER NOT NULL, paid_at INTEGER, reference TEXT
    ) STRICT;

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      -- A signed-in user, or a device nobody has signed in on.
      owner_id TEXT NOT NULL,
      request_id TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('pending','checking','charging','stopping','billing','finished','failed')),
      network TEXT NOT NULL, network_name TEXT NOT NULL, test INTEGER NOT NULL,
      operator_id TEXT REFERENCES operators(id), commission_bp INTEGER NOT NULL DEFAULT 0, settlement_id TEXT REFERENCES settlements(id),
      station_id TEXT NOT NULL, station_name TEXT NOT NULL,
      connector_id TEXT NOT NULL, connector_label TEXT NOT NULL, connector_type TEXT NOT NULL, kw REAL NOT NULL,
      paise_per_kwh INTEGER NOT NULL, hold_paise INTEGER NOT NULL,
      wh INTEGER NOT NULL DEFAULT 0, watts INTEGER NOT NULL DEFAULT 0, battery INTEGER,
      energy_paise INTEGER, gst_paise INTEGER, total_paise INTEGER,
      end_reason TEXT, failure TEXT,
      created_at INTEGER NOT NULL, started_at INTEGER, reading_at INTEGER, ended_at INTEGER,
      UNIQUE (owner_id, request_id)
    ) STRICT;

    -- The database itself refuses a second active charge for one driver, or on one connector.
    CREATE UNIQUE INDEX IF NOT EXISTS one_per_driver ON sessions(owner_id) WHERE state NOT IN ('finished','failed');
    CREATE UNIQUE INDEX IF NOT EXISTS one_per_connector ON sessions(network, station_id, connector_id) WHERE state NOT IN ('finished','failed');
    CREATE INDEX IF NOT EXISTS by_operator ON sessions(operator_id, created_at);

    -- What happened and when. Rows are only ever added.
    CREATE TABLE IF NOT EXISTS session_events (
      id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), at INTEGER NOT NULL, state TEXT NOT NULL, note TEXT
    ) STRICT;

    -- What each network last told us about a charge, and its final records.
    CREATE TABLE IF NOT EXISTS ocpi_sessions (
      ref TEXT PRIMARY KEY REFERENCES sessions(id), ocpi_id TEXT, status TEXT NOT NULL, wh INTEGER NOT NULL DEFAULT 0, watts INTEGER, failure TEXT, updated_at INTEGER NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS ocpi_records (
      operator_id TEXT NOT NULL REFERENCES operators(id), id TEXT NOT NULL, ref TEXT REFERENCES sessions(id), wh INTEGER NOT NULL, body TEXT NOT NULL, received_at INTEGER NOT NULL,
      PRIMARY KEY (operator_id, id)
    ) STRICT;

    CREATE TABLE IF NOT EXISTS tickets (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, session_id TEXT REFERENCES sessions(id), message TEXT NOT NULL, reply TEXT,
      status TEXT NOT NULL CHECK (status IN ('open','closed')), created_at INTEGER NOT NULL, closed_at INTEGER
    ) STRICT;
    CREATE TABLE IF NOT EXISTS bookings (
      id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, network TEXT NOT NULL, network_name TEXT NOT NULL, station_id TEXT NOT NULL, station_name TEXT NOT NULL,
      connector_id TEXT NOT NULL, connector_label TEXT NOT NULL, connector_type TEXT NOT NULL, kw REAL NOT NULL, paise_per_kwh INTEGER NOT NULL,
      start_at INTEGER NOT NULL, state TEXT NOT NULL CHECK (state IN ('booked','used','cancelled')), created_at INTEGER NOT NULL
    ) STRICT;
    -- The database itself refuses two bookings for one slot.
    CREATE UNIQUE INDEX IF NOT EXISTS one_per_slot ON bookings(network, station_id, connector_id, start_at) WHERE state = 'booked';
    CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, user_id TEXT NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT) STRICT;

    CREATE TABLE IF NOT EXISTS test_payments (
      session_id TEXT PRIMARY KEY, held INTEGER NOT NULL, taken INTEGER, state TEXT NOT NULL CHECK (state IN ('held','captured','released'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS test_charges (
      ref TEXT PRIMARY KEY, station_id TEXT NOT NULL, connector_id TEXT NOT NULL, started_at INTEGER NOT NULL, stopped_at INTEGER
    ) STRICT;
  `);
  return db;
}

/** All of the changes, or none of them. */
export function together<T>(db: DatabaseSync, job: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const r = job();
    db.exec("COMMIT");
    return r;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
