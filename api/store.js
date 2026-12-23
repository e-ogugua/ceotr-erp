/** Local enquiry store. Records persist in SQLite. Not a hosted production database. */
import { join } from "node:path";
import { nextCounter, openStore, readDocument, readLegacyJson, sqlitePath, withTransaction, writeDocument } from "./db.js";

function configuredPath() {
  return process.env.CEOTR_DATA_FILE || join(process.cwd(), "data", "enquiries.json");
}

function db() {
  const path = sqlitePath(configuredPath(), "enquiries.sqlite");
  const store = openStore(path);
  const existing = readDocument(store, "enquiries", null);
  if (existing == null) {
    const legacy = configuredPath().endsWith(".json") ? readLegacyJson(configuredPath()) : null;
    writeDocument(store, "enquiries", Array.isArray(legacy) ? legacy : []);
  }
  return store;
}

export function readEnquiries() {
  return readDocument(db(), "enquiries", []);
}

export function writeEnquiries(rows) {
  const store = db();
  withTransaction(store, () => writeDocument(store, "enquiries", rows));
}

export function nextQuoteNumber(rows, now = new Date()) {
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  const prefix = `QT-${day}-`;
  const seq = rows.filter((row) => String(row.quoteNumber || "").startsWith(prefix)).length + 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
}

export function allocateQuoteNumber(now = new Date()) {
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  const store = db();
  return withTransaction(store, () => {
    const seq = nextCounter(store, `quote-${day}`);
    return `QT-${day}-${String(seq).padStart(4, "0")}`;
  });
}

export function findDuplicateQuote(rows, email, service) {
  const needleEmail = String(email || "").trim().toLowerCase();
  const needleService = String(service || "").trim().toLowerCase();
  return rows.find(
    (row) =>
      row.kind === "quote" &&
      String(row.email || "").trim().toLowerCase() === needleEmail &&
      String(row.service || "").trim().toLowerCase() === needleService &&
      row.status !== "cancelled",
  );
}

export function saveQuoteRequest(entry) {
  const store = db();
  return withTransaction(store, () => {
    const rows = readDocument(store, "enquiries", []);
    const duplicate = findDuplicateQuote(rows, entry.email, entry.service);
    if (duplicate) return { duplicate };
    const day = new Date().toISOString().slice(0, 10).replaceAll("-", "");
    const seq = nextCounter(store, `quote-${day}`);
    const quoteNumber = `QT-${day}-${String(seq).padStart(4, "0")}`;
    const saved = { ...entry, kind: "quote", quoteNumber, status: "draft", createdAt: new Date().toISOString() };
    rows.push(saved);
    writeDocument(store, "enquiries", rows);
    return { saved };
  });
}
