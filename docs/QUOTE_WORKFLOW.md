# CEOTR quote workflow

Date: 2026-12-19, Africa/Lagos
Branch: `cursor/ceotr-quote-validation-b115`

Quote, booking, contact, and newsletter requests are validated on the server and stored in a local SQLite database. If an older `data/enquiries.json` file exists and the SQLite store is empty, those rows are imported once.

Quote numbers look like `QT-20261219-0001`. The sequence is allocated inside a SQLite transaction. A second request with the same email and service returns 409.

Email HTML escapes the submitted name, email, service, and message. Sending stays off unless `CEOTR_SEND_EMAIL=1`. When sending is enabled, `SMTP_HOST`, `SMTP_USER`, and `ORDER_EMAIL_FROM` must also be set. A saved request whose notification email fails returns 502. The response does not say the email was sent. Tests do not send mail.

`GET /api/enquiries` requires `Authorization: Bearer` plus `CEOTR_ADMIN_TOKEN`. The token comparison uses a fixed-length digest. If that token is unset, the route returns 503.

Commercial records use the same admin token and a separate SQLite document:

- `POST /api/commerce/customers`
- `POST /api/commerce/quotations` with catalogue line items, currency, and tax
- `GET /api/commerce/quotations/:number/pdf`
- `POST /api/commerce/invoices` and `POST /api/commerce/invoices/status`
- `POST /api/commerce/projects`
- `POST /api/commerce/recurring`
- `GET /api/commerce` for the stored records and a totals report
- `GET /api/commerce/audit` for the commercial audit log

Quotation numbers use the same daily `QT-` sequence. An identical open quotation for the same customer, currency, tax, and lines is refused. An invoice number is `INV-` plus the quotation number without the `QT-` prefix. A second invoice for the same quotation returns 409. Invoice status moves draft to sent, then sent to paid or overdue. A paid or cancelled invoice cannot move again. PDF text is a development document and is not a demand for payment.

The local demonstration screen is `/commerce`. Start the API with `CEOTR_ADMIN_TOKEN` set, then start Vite. The token is typed on that screen and is not stored in the page source.

This is a development workflow. It is not deployed. No payments were enabled. SQLite here is a local file, not a hosted multi-user database. Email stays off unless `CEOTR_SEND_EMAIL=1`.

## Checks

```bash
npm run lint
npm run build
npm run test:api
```
