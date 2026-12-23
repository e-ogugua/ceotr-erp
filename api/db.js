/** Local SQLite store for CEOTR development records. Not a hosted production database. */
import { mkdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const handles = new Map();

export function sqlitePath(configured, fallbackName) {
  const path = configured || join(process.cwd(), "data", fallbackName);
  return path.endsWith(".json") ? path.replace(/\.json$/, ".sqlite") : path;
}

export function openStore(path) {
  if (handles.has(path)) return handles.get(path);
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS documents (
      name TEXT PRIMARY KEY,
      body TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS counters (
      name TEXT PRIMARY KEY,
      value INTEGER NOT NULL
    );
  `);
  handles.set(path, db);
  return db;
}

export function readDocument(db, name, fallback) {
  const row = db.prepare("SELECT body FROM documents WHERE name = ?").get(name);
  if (!row) return fallback;
  return JSON.parse(row.body);
}

export function writeDocument(db, name, value) {
  db.prepare(`
    INSERT INTO documents (name, body) VALUES (?, ?)
    ON CONFLICT(name) DO UPDATE SET body = excluded.body
  `).run(name, JSON.stringify(value));
}

export function withTransaction(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function nextCounter(db, name) {
  const row = db.prepare("SELECT value FROM counters WHERE name = ?").get(name);
  const value = (row?.value || 0) + 1;
  db.prepare(`
    INSERT INTO counters (name, value) VALUES (?, ?)
    ON CONFLICT(name) DO UPDATE SET value = excluded.value
  `).run(name, value);
  return value;
}

export function readLegacyJson(path) {
  if (!path || !existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}
