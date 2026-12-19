import test from 'node:test';
import assert from 'node:assert/strict';
import { validateEnquiry } from './validate.js';

test('quote validation rejects a missing name and a bad email', () => {
  const errors = validateEnquiry({ name: '', email: 'not-an-email', service: 'Website' }, ['name', 'email', 'service']);
  assert.ok(errors.includes('name is required'));
  assert.ok(errors.includes('email is invalid'));
});

test('quote validation accepts a complete enquiry', () => {
  const errors = validateEnquiry(
    { name: 'Test Client', email: 'client@example.com', service: 'Farm software' },
    ['name', 'email', 'service'],
  );
  assert.deepEqual(errors, []);
});
