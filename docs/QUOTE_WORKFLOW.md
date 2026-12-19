# CEOTR quote workflow

Date: 2026-12-19, Africa/Lagos
Branch: `cursor/ceotr-quote-validation-b115`

Quote, booking, contact, and newsletter requests are validated on the server and stored in `data/enquiries.json` when the API can write that file. Quote numbers look like `QT-20261219-0001`. A second request with the same email and service returns 409.

Email HTML escapes the submitted name, email, service, and message. Sending stays off unless `CEOTR_SEND_EMAIL=1`. Tests do not send mail.

`GET /api/enquiries` requires `Authorization: Bearer` plus `CEOTR_ADMIN_TOKEN`. If that token is unset, the route returns 503.

Commercial records live behind the same admin token:

- `POST /api/commerce/customers`
- `POST /api/commerce/quotations` with catalogue line items, currency, and tax
- `GET /api/commerce/quotations/:number/pdf`
- `POST /api/commerce/invoices` and `POST /api/commerce/invoices/status`
- `POST /api/commerce/projects`
- `POST /api/commerce/recurring`
- `GET /api/commerce` for the stored records and a totals report

A second invoice for the same quotation returns 409. PDF text is a development document and is not a demand for payment.

This is a development workflow. It is not deployed. No payments were enabled. The file store is not a shared production database. Email stays off unless `CEOTR_SEND_EMAIL=1`.
