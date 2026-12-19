/** Local enquiry store for development. Not a production database. */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

function storePath() {
  return process.env.CEOTR_DATA_FILE || join(process.cwd(), "data", "enquiries.json");
}

export function readEnquiries() {
  try {
    return JSON.parse(readFileSync(storePath(), "utf8"));
  } catch {
    return [];
  }
}

export function writeEnquiries(rows) {
  const path = storePath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(rows, null, 2));
}

export function nextQuoteNumber(rows, now = new Date()) {
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  const prefix = `QT-${day}-`;
  const seq = rows.filter((row) => String(row.quoteNumber || "").startsWith(prefix)).length + 1;
  return `${prefix}${String(seq).padStart(4, "0")}`;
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
