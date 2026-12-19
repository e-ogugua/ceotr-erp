import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
import { validateEnquiry } from './validate.js';
import { escapeHtml } from './escape.js';
import { findDuplicateQuote, nextQuoteNumber, readEnquiries, writeEnquiries } from './store.js';
import {
  createCustomer,
  createInvoice,
  createProject,
  createQuotation,
  createRecurring,
  readCommerce,
  report,
  setInvoiceStatus,
  writeCommerce,
} from './commerce.js';
import { renderPdf } from './pdf.js';

dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

const recent = new Map();

function tooMany(key) {
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const stamps = (recent.get(key) || []).filter((stamp) => now - stamp < windowMs);
  if (stamps.length >= 5) {
    recent.set(key, stamps);
    return true;
  }
  stamps.push(now);
  recent.set(key, stamps);
  return false;
}

async function sendEmail(to, subject, text, html) {
  if (process.env.CEOTR_SEND_EMAIL !== '1') {
    return { sent: false, skipped: true, reason: 'Email sending is disabled until CEOTR_SEND_EMAIL=1.' };
  }
  if (!to) return { sent: false, skipped: true, reason: 'No recipient.' };
  try {
    await transporter.sendMail({
      from: process.env.ORDER_EMAIL_FROM,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, skipped: false };
  } catch (error) {
    return { sent: false, skipped: false, reason: error instanceof Error ? error.message : 'Email delivery failed' };
  }
}

function adminAllowed(req) {
  const expected = process.env.CEOTR_ADMIN_TOKEN;
  if (!expected) return false;
  const header = req.headers?.authorization || req.headers?.Authorization || '';
  return header === `Bearer ${expected}`;
}

export default async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/enquiries') {
    if (!process.env.CEOTR_ADMIN_TOKEN) {
      res.status(503).json({ success: false, message: 'Admin access is not configured.' });
      return;
    }
    if (!adminAllowed(req)) {
      res.status(401).json({ success: false, message: 'Admin authorization is required.' });
      return;
    }
    res.status(200).json({ success: true, enquiries: readEnquiries() });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/mock/book') {
    const errors = validateEnquiry(req.body, ['name', 'email', 'service']);
    if (errors.length) {
      res.status(400).json({ success: false, message: 'Booking request is incomplete', errors });
      return;
    }
    const { name, email, service } = req.body;
    if (tooMany(`book:${email}`)) {
      res.status(429).json({ success: false, message: 'Too many booking requests. Try again later.' });
      return;
    }
    const rows = readEnquiries();
    const bookingId = `BK${Date.now()}`;
    rows.push({ kind: 'booking', bookingId, name, email, service, createdAt: new Date().toISOString() });
    writeEnquiries(rows);
    const mail = await sendEmail(
      process.env.ORDER_NOTIFICATIONS_EMAIL,
      'New Booking Received',
      `New booking from ${name} for ${service}. Contact: ${email}`,
      `<h2>New Booking Received</h2><p><strong>Name:</strong> ${escapeHtml(name)}</p><p><strong>Service:</strong> ${escapeHtml(service)}</p><p><strong>Email:</strong> ${escapeHtml(email)}</p>`,
    );
    res.status(200).json({ success: true, message: 'Booking submitted successfully', bookingId, email: mail });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/mock/quote') {
    const errors = validateEnquiry(req.body, ['name', 'email', 'service']);
    if (errors.length) {
      res.status(400).json({ success: false, message: 'Quote request is incomplete', errors });
      return;
    }
    const { name, email, service } = req.body;
    if (tooMany(`quote:${email}`)) {
      res.status(429).json({ success: false, message: 'Too many quote requests. Try again later.' });
      return;
    }
    const rows = readEnquiries();
    const duplicate = findDuplicateQuote(rows, email, service);
    if (duplicate) {
      res.status(409).json({
        success: false,
        message: 'A quote request for this email and service is already recorded.',
        quoteNumber: duplicate.quoteNumber,
      });
      return;
    }
    const quoteNumber = nextQuoteNumber(rows);
    rows.push({
      kind: 'quote',
      quoteNumber,
      name: String(name).trim(),
      email: String(email).trim(),
      service: String(service).trim(),
      status: 'draft',
      createdAt: new Date().toISOString(),
    });
    writeEnquiries(rows);
    const mail = await sendEmail(
      process.env.ORDER_NOTIFICATIONS_EMAIL,
      'New Quote Request',
      `New quote request ${quoteNumber} from ${name} for ${service}. Contact: ${email}`,
      `<h2>New Quote Request</h2><p><strong>Quote:</strong> ${escapeHtml(quoteNumber)}</p><p><strong>Name:</strong> ${escapeHtml(name)}</p><p><strong>Service:</strong> ${escapeHtml(service)}</p><p><strong>Email:</strong> ${escapeHtml(email)}</p>`,
    );
    res.status(200).json({
      success: true,
      message: 'Quote request submitted successfully',
      quoteId: quoteNumber,
      quoteNumber,
      email: mail,
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/mock/contact') {
    const errors = validateEnquiry(req.body, ['name', 'email', 'message']);
    if (errors.length) {
      res.status(400).json({ success: false, message: 'Contact request is incomplete', errors });
      return;
    }
    const { name, email, message } = req.body;
    if (tooMany(`contact:${email}`)) {
      res.status(429).json({ success: false, message: 'Too many contact requests. Try again later.' });
      return;
    }
    const rows = readEnquiries();
    const contactId = `CT${Date.now()}`;
    rows.push({ kind: 'contact', contactId, name, email, message, createdAt: new Date().toISOString() });
    writeEnquiries(rows);
    const adminMail = await sendEmail(
      process.env.ORDER_NOTIFICATIONS_EMAIL,
      'New Contact Form Submission',
      `New contact from ${name}. Message: ${message}. Contact: ${email}`,
      `<h2>New Contact Form Submission</h2><p><strong>Name:</strong> ${escapeHtml(name)}</p><p><strong>Email:</strong> ${escapeHtml(email)}</p><p><strong>Message:</strong> ${escapeHtml(message)}</p>`,
    );
    const userMail = await sendEmail(
      email,
      'Contact Form Received - CEOTR Ltd',
      `Hi ${name}, thank you for contacting us.`,
      `<h2>Contact Received</h2><p>Hi ${escapeHtml(name)},</p><p>Thank you for reaching out to CEOTR Ltd.</p>`,
    );
    res.status(200).json({
      success: true,
      message: 'Contact form submitted successfully',
      contactId,
      email: { admin: adminMail, user: userMail },
    });
    return;
  }

  if (req.method === 'POST' && req.url === '/api/mock/newsletter') {
    const errors = validateEnquiry(req.body, ['email']);
    if (errors.length) {
      res.status(400).json({ success: false, message: 'Newsletter request is incomplete', errors });
      return;
    }
    const { email } = req.body;
    const rows = readEnquiries();
    if (rows.some((row) => row.kind === 'newsletter' && String(row.email).toLowerCase() === String(email).toLowerCase())) {
      res.status(409).json({ success: false, message: 'This email is already subscribed.' });
      return;
    }
    const subscriptionId = `NL${Date.now()}`;
    rows.push({ kind: 'newsletter', subscriptionId, email, createdAt: new Date().toISOString() });
    writeEnquiries(rows);
    const mail = await sendEmail(
      process.env.ORDER_NOTIFICATIONS_EMAIL,
      'New Newsletter Subscription',
      `New newsletter subscription from ${email}`,
      `<h2>New Newsletter Subscription</h2><p><strong>Email:</strong> ${escapeHtml(email)}</p>`,
    );
    res.status(200).json({ success: true, message: 'Newsletter subscription successful', subscriptionId, email: mail });
    return;
  }

  if (req.url?.startsWith('/api/commerce')) {
    if (!process.env.CEOTR_ADMIN_TOKEN) {
      res.status(503).json({ success: false, message: 'Admin access is not configured.' });
      return;
    }
    if (!adminAllowed(req)) {
      res.status(401).json({ success: false, message: 'Admin authorization is required.' });
      return;
    }
    const data = readCommerce();
    if (req.method === 'GET' && req.url === '/api/commerce') {
      res.status(200).json({ success: true, ...data, report: report(data) });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/commerce/customers') {
      const result = createCustomer(data, req.body || {});
      if (result.errors) {
        res.status(400).json({ success: false, errors: result.errors });
        return;
      }
      writeCommerce(data);
      res.status(result.duplicate ? 200 : 201).json({ success: true, customer: result.customer, duplicate: Boolean(result.duplicate) });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/commerce/quotations') {
      const result = createQuotation(data, req.body || {});
      if (result.errors) {
        res.status(400).json({ success: false, errors: result.errors });
        return;
      }
      writeCommerce(data);
      res.status(201).json({ success: true, quotation: result.quotation });
      return;
    }
    if (req.method === 'GET' && req.url?.startsWith('/api/commerce/quotations/') && req.url.endsWith('/pdf')) {
      const number = decodeURIComponent(req.url.slice('/api/commerce/quotations/'.length, -'/pdf'.length));
      const quotation = data.quotations.find((row) => row.number === number);
      if (!quotation) {
        res.status(404).json({ success: false, message: 'Quotation not found.' });
        return;
      }
      const pdf = renderPdf(`Quotation ${quotation.number}`, [
        `Customer ${quotation.customerId}`,
        `Currency ${quotation.currency}`,
        ...quotation.lines.map((line) => `${line.description} x${line.quantity} = ${line.lineTotal}`),
        `Tax ${quotation.tax}`,
        `Total ${quotation.total}`,
        'Development document. Not a demand for payment.',
      ]);
      res.setHeader('Content-Type', 'application/pdf');
      res.status(200).send(pdf);
      return;
    }
    if (req.method === 'POST' && req.url === '/api/commerce/invoices') {
      const result = createInvoice(data, req.body || {});
      if (result.errors) {
        res.status(result.invoice ? 409 : 400).json({ success: false, errors: result.errors, invoice: result.invoice });
        return;
      }
      writeCommerce(data);
      res.status(201).json({ success: true, invoice: result.invoice });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/commerce/invoices/status') {
      const result = setInvoiceStatus(data, req.body?.number, req.body?.status);
      if (result.errors) {
        res.status(400).json({ success: false, errors: result.errors });
        return;
      }
      writeCommerce(data);
      res.status(200).json({ success: true, invoice: result.invoice });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/commerce/projects') {
      const result = createProject(data, req.body || {});
      if (result.errors) {
        res.status(400).json({ success: false, errors: result.errors });
        return;
      }
      writeCommerce(data);
      res.status(201).json({ success: true, project: result.project });
      return;
    }
    if (req.method === 'POST' && req.url === '/api/commerce/recurring') {
      const result = createRecurring(data, req.body || {});
      if (result.errors) {
        res.status(400).json({ success: false, errors: result.errors });
        return;
      }
      writeCommerce(data);
      res.status(201).json({ success: true, recurring: result.recurring });
      return;
    }
    res.status(404).json({ success: false, message: 'Not found' });
    return;
  }

  res.status(404).json({ success: false, message: 'Not found' });
};
