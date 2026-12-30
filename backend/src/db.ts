import { DatabaseSync } from "node:sqlite";

/** One file on disk, so charges survive a server restart. Move to PostgreSQL before running more than one server. */
export function openDb(file: string): DatabaseSync {
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;

    CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL
    ) STRICT;

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      device_id TEXT NOT NULL REFERENCES devices(id),
      request_id TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('pending','checking','charging','stopping','billing','finished','failed')),
      network TEXT NOT NULL, network_name TEXT NOT NULL, test INTEGER NOT NULL,
      station_id TEXT NOT NULL, station_name TEXT NOT NULL,
      connector_id TEXT NOT NULL, connector_label TEXT NOT NULL, connector_type TEXT NOT NULL, kw REAL NOT NULL,
      paise_per_kwh INTEGER NOT NULL, hold_paise INTEGER NOT NULL,
      wh INTEGER NOT NULL DEFAULT 0, watts INTEGER NOT NULL DEFAULT 0, battery INTEGER,
      energy_paise INTEGER, gst_paise INTEGER, total_paise INTEGER,
      end_reason TEXT, failure TEXT,
      created_at INTEGER NOT NULL, started_at INTEGER, reading_at INTEGER, ended_at INTEGER,
      UNIQUE (device_id, request_id)
    ) STRICT;

    -- The database itself refuses a second active charge for one driver, or on one connector.
    CREATE UNIQUE INDEX IF NOT EXISTS one_per_device ON sessions(device_id) WHERE state NOT IN ('finished','failed');
    CREATE UNIQUE INDEX IF NOT EXISTS one_per_connector ON sessions(network, station_id, connector_id) WHERE state NOT IN ('finished','failed');

    -- What happened and when. Rows are only ever added.
    CREATE TABLE IF NOT EXISTS session_events (
      id INTEGER PRIMARY KEY, session_id TEXT NOT NULL REFERENCES sessions(id), at INTEGER NOT NULL, state TEXT NOT NULL, note TEXT
    ) STRICT;

    CREATE TABLE IF NOT EXISTS test_payments (
      session_id TEXT PRIMARY KEY, held INTEGER NOT NULL, taken INTEGER, state TEXT NOT NULL CHECK (state IN ('held','captured','released'))
    ) STRICT;
    CREATE TABLE IF NOT EXISTS test_charges (
      ref TEXT PRIMARY KEY, station_id TEXT NOT NULL, connector_id TEXT NOT NULL, started_at INTEGER NOT NULL, stopped_at INTEGER
    ) STRICT;
  `);
  return db;
}
