import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  createCustomer,
  createInvoice,
  createQuotation,
  emptyCommerce,
  readCommerce,
  report,
  setInvoiceStatus,
  writeCommerce,
} from "./commerce.js";
import { renderPdf } from "./pdf.js";

test("quotation totals, duplicate invoices, and server validation", () => {
  const dir = mkdtempSync(join(tmpdir(), "ceotr-commerce-"));
  process.env.CEOTR_COMMERCE_FILE = join(dir, "commerce.json");
  const data = emptyCommerce();
  const bad = createCustomer(data, { name: "", email: "nope" });
  assert.ok(bad.errors.length);
  const { customer } = createCustomer(data, { name: "Ada Farms", email: "ada@example.test", company: "Ada" });
  const rejected = createQuotation(data, { customerId: customer.id, currency: "NGN", taxRate: 7.5, lines: [{ catalogueId: "CAT-001", quantity: 1.5 }] });
  assert.ok(rejected.errors.length);
  const { quotation } = createQuotation(data, {
    customerId: customer.id,
    currency: "NGN",
    taxRate: 7.5,
    lines: [{ catalogueId: "CAT-001", quantity: 2 }],
  });
  assert.equal(quotation.subtotal, 300000);
  assert.equal(quotation.tax, 22500);
  assert.equal(quotation.total, 322500);
  const first = createInvoice(data, { quotationNumber: quotation.number });
  const second = createInvoice(data, { quotationNumber: quotation.number });
  assert.equal(first.invoice.number.startsWith("INV-"), true);
  assert.match(quotation.number, /^QT-\d{8}-\d{4}$/);
  assert.ok(second.errors.length);
  const duplicateQuote = createQuotation(data, {
    customerId: customer.id,
    currency: "NGN",
    taxRate: 7.5,
    lines: [{ catalogueId: "CAT-001", quantity: 2 }],
  });
  assert.ok(duplicateQuote.errors.length);
  const skipped = setInvoiceStatus(data, first.invoice.number, "paid");
  assert.ok(skipped.errors.length);
  assert.equal(setInvoiceStatus(data, first.invoice.number, "sent").invoice.status, "sent");
  const paid = setInvoiceStatus(data, first.invoice.number, "paid");
  assert.equal(paid.invoice.status, "paid");
  assert.ok(setInvoiceStatus(data, first.invoice.number, "draft").errors.length);
  writeCommerce(data);
  const loaded = readCommerce();
  assert.equal(report(loaded).paidInvoices, 1);
  const pdf = renderPdf(quotation.number, [`Total ${quotation.total}`]);
  assert.equal(pdf.startsWith("%PDF-1.4"), true);
});
