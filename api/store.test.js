import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { escapeHtml } from './escape.js';
import { findDuplicateQuote, nextQuoteNumber, readEnquiries, writeEnquiries } from './store.js';

test('html escaping protects email markup', () => {
  assert.equal(escapeHtml(`<script>alert("x")</script>`), '&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
});

test('quote numbers increase and duplicates are found', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ceotr-'));
  process.env.CEOTR_DATA_FILE = join(dir, 'enquiries.json');
  assert.deepEqual(readEnquiries(), []);
  const first = nextQuoteNumber([], new Date('2026-12-19T00:00:00Z'));
  assert.equal(first, 'QT-20261219-0001');
  const rows = [{ kind: 'quote', quoteNumber: first, email: 'a@example.com', service: 'Farm', status: 'draft' }];
  writeEnquiries(rows);
  assert.equal(readEnquiries().length, 1);
  assert.equal(nextQuoteNumber(rows, new Date('2026-12-19T00:00:00Z')), 'QT-20261219-0002');
  assert.equal(findDuplicateQuote(rows, 'A@example.com', 'farm')?.quoteNumber, first);
});

test('quote allocation persists and rejects a duplicate request', async () => {
  const { saveQuoteRequest } = await import('./store.js');
  const dir = mkdtempSync(join(tmpdir(), 'ceotr-quote-'));
  process.env.CEOTR_DATA_FILE = join(dir, 'enquiries.json');
  const first = saveQuoteRequest({ name: 'Ada', email: 'ada@example.com', service: 'Farm' });
  assert.match(first.saved.quoteNumber, /^QT-\d{8}-0001$/);
  const again = saveQuoteRequest({ name: 'Ada', email: 'ADA@example.com', service: 'farm' });
  assert.equal(again.duplicate.quoteNumber, first.saved.quoteNumber);
  assert.equal(readEnquiries().length, 1);
});
