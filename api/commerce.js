/** Development commercial records. SQLite-backed. Not a live billing system. */
import { join } from "node:path";
import { nextCounter, openStore, readDocument, readLegacyJson, sqlitePath, withTransaction, writeDocument } from "./db.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CURRENCIES = new Set(["NGN", "USD", "GBP", "EUR"]);
const INVOICE_STATUSES = new Set(["draft", "sent", "paid", "overdue", "cancelled"]);

export function commercePath() {
  return process.env.CEOTR_COMMERCE_FILE || join(process.cwd(), "data", "commerce.json");
}

export function emptyCommerce() {
  return {
    customers: [],
    catalogue: [
      { id: "CAT-001", name: "Business process review", unitPrice: 150000, currency: "NGN" },
      { id: "CAT-002", name: "Software implementation day", unitPrice: 250000, currency: "NGN" },
      { id: "CAT-003", name: "Monthly support retainer", unitPrice: 80000, currency: "NGN" },
    ],
    quotations: [],
    invoices: [],
    projects: [],
    recurring: [],
    audit: [],
  };
}

function commerceDb() {
  const configured = commercePath();
  const store = openStore(sqlitePath(configured, "commerce.sqlite"));
  const existing = readDocument(store, "commerce", null);
  if (existing == null) {
    const legacy = configured.endsWith(".json") ? readLegacyJson(configured) : null;
    writeDocument(store, "commerce", legacy ? { ...emptyCommerce(), ...legacy } : emptyCommerce());
  }
  return store;
}

export function readCommerce() {
  return { ...emptyCommerce(), ...readDocument(commerceDb(), "commerce", emptyCommerce()) };
}

export function writeCommerce(data) {
  const store = commerceDb();
  withTransaction(store, () => writeDocument(store, "commerce", data));
}

export function nextQuotationNumber(now = new Date()) {
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  const store = commerceDb();
  return withTransaction(store, () => {
    const seq = nextCounter(store, `quotation-${day}`);
    return `QT-${day}-${String(seq).padStart(4, "0")}`;
  });
}

function audit(data, action, detail) {
  data.audit.push({ action, detail, at: new Date().toISOString() });
}

function money(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function createCustomer(data, body) {
  const errors = [];
  if (!String(body.name || "").trim()) errors.push("name is required");
  if (!EMAIL.test(String(body.email || "").trim())) errors.push("email is invalid");
  if (errors.length) return { errors };
  const email = String(body.email).trim().toLowerCase();
  const existing = data.customers.find((row) => row.email === email);
  if (existing) return { customer: existing, duplicate: true };
  const customer = {
    id: `CU-${String(data.customers.length + 1).padStart(4, "0")}`,
    name: String(body.name).trim(),
    email,
    phone: String(body.phone || "").trim(),
    company: String(body.company || "").trim(),
  };
  data.customers.push(customer);
  audit(data, "customer.create", customer.id);
  return { customer };
}

export function createQuotation(data, body) {
  const errors = [];
  const customer = data.customers.find((row) => row.id === body.customerId);
  if (!customer) errors.push("customerId is required");
  if (!CURRENCIES.has(body.currency)) errors.push("currency must be NGN, USD, GBP, or EUR");
  if (!money(body.taxRate) || body.taxRate > 100) errors.push("taxRate must be between 0 and 100");
  if (!Array.isArray(body.lines) || body.lines.length === 0) errors.push("at least one line item is required");
  const lines = [];
  for (const line of body.lines || []) {
    const item = data.catalogue.find((row) => row.id === line.catalogueId);
    if (!item) errors.push("catalogueId is unknown");
    if (!Number.isInteger(line.quantity) || line.quantity < 1) errors.push("quantity must be a whole number of at least 1");
    if (item && Number.isInteger(line.quantity) && line.quantity > 0) {
      lines.push({
        catalogueId: item.id,
        description: item.name,
        quantity: line.quantity,
        unitPrice: item.unitPrice,
        lineTotal: item.unitPrice * line.quantity,
      });
    }
  }
  if (errors.length) return { errors };
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const tax = Math.round(subtotal * (body.taxRate / 100) * 100) / 100;
  const fingerprint = JSON.stringify({
    customerId: customer.id,
    currency: body.currency,
    taxRate: body.taxRate,
    lines: lines.map((line) => [line.catalogueId, line.quantity]),
  });
  const duplicate = data.quotations.find((row) => row.status !== "cancelled" && row.fingerprint === fingerprint);
  if (duplicate) return { errors: ["An identical draft quotation already exists."], quotation: duplicate };
  const number = body.number || nextQuotationNumber();
  if (data.quotations.some((row) => row.number === number)) {
    return { errors: ["Quotation number is already used."] };
  }
  const quotation = {
    number,
    customerId: customer.id,
    currency: body.currency,
    taxRate: body.taxRate,
    lines,
    subtotal,
    tax,
    total: subtotal + tax,
    status: "draft",
    fingerprint,
    createdAt: new Date().toISOString(),
  };
  data.quotations.push(quotation);
  audit(data, "quotation.create", number);
  return { quotation };
}

export function createInvoice(data, body) {
  const quotation = data.quotations.find((row) => row.number === body.quotationNumber);
  if (!quotation) return { errors: ["quotationNumber is unknown"] };
  const existing = data.invoices.find((row) => row.quotationNumber === quotation.number && row.status !== "cancelled");
  if (existing) return { errors: ["An invoice already exists for this quotation."], invoice: existing };
  const invoice = {
    number: `INV-${quotation.number.slice(3)}`,
    quotationNumber: quotation.number,
    customerId: quotation.customerId,
    currency: quotation.currency,
    total: quotation.total,
    status: "draft",
    createdAt: new Date().toISOString(),
  };
  data.invoices.push(invoice);
  quotation.status = "invoiced";
  audit(data, "invoice.create", invoice.number);
  return { invoice };
}

const NEXT_STATUS = {
  draft: new Set(["sent", "cancelled"]),
  sent: new Set(["paid", "overdue", "cancelled"]),
  overdue: new Set(["paid", "cancelled"]),
  paid: new Set(),
  cancelled: new Set(),
};

export function setInvoiceStatus(data, number, status) {
  if (!INVOICE_STATUSES.has(status)) return { errors: ["status is not allowed"] };
  const invoice = data.invoices.find((row) => row.number === number);
  if (!invoice) return { errors: ["invoice is unknown"] };
  if (!NEXT_STATUS[invoice.status]?.has(status)) {
    return { errors: [`invoice cannot move from ${invoice.status} to ${status}`] };
  }
  invoice.status = status;
  audit(data, "invoice.status", `${number} ${status}`);
  return { invoice };
}

export function createProject(data, body) {
  if (!String(body.name || "").trim() || !data.customers.some((row) => row.id === body.customerId)) {
    return { errors: ["project needs a name and a known customer"] };
  }
  const project = {
    id: `PR-${String(data.projects.length + 1).padStart(4, "0")}`,
    name: String(body.name).trim(),
    customerId: body.customerId,
    status: "planned",
  };
  data.projects.push(project);
  audit(data, "project.create", project.id);
  return { project };
}

export function createRecurring(data, body) {
  if (!data.customers.some((row) => row.id === body.customerId) || !money(body.amount) || !CURRENCIES.has(body.currency)) {
    return { errors: ["recurring service needs a customer, amount, and currency"] };
  }
  if (!["monthly", "quarterly", "yearly"].includes(body.interval)) {
    return { errors: ["interval must be monthly, quarterly, or yearly"] };
  }
  const recurring = {
    id: `RC-${String(data.recurring.length + 1).padStart(4, "0")}`,
    customerId: body.customerId,
    description: String(body.description || "").trim() || "Recurring service",
    amount: body.amount,
    currency: body.currency,
    interval: body.interval,
    active: true,
  };
  data.recurring.push(recurring);
  audit(data, "recurring.create", recurring.id);
  return { recurring };
}

export function report(data) {
  const invoiced = data.invoices.filter((row) => row.status !== "cancelled");
  return {
    customers: data.customers.length,
    draftQuotations: data.quotations.filter((row) => row.status === "draft").length,
    invoices: invoiced.length,
    paidInvoices: invoiced.filter((row) => row.status === "paid").length,
    openInvoiceTotal: invoiced.filter((row) => row.status !== "paid").reduce((sum, row) => sum + row.total, 0),
    projects: data.projects.length,
    activeRecurring: data.recurring.filter((row) => row.active).length,
  };
}
