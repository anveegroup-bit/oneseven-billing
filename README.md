# oneSEVEN Billing

GST billing for Indian businesses: quotations and tax invoices, payment links with UPI QR codes, payment confirmations and sales reports. A standalone oneSEVEN app with its own login, team and database.

## What it does

- **Business details:** legal name, GSTIN, state, address, UPI ID, bank account, numbering prefixes and invoice terms.
- **Customers and items:** GSTIN check-digit validation, and HSN/SAC codes with GST rates.
- **Quotations and GST invoices:**
  - CGST + SGST for same-state customers, IGST for other states, based on the place of supply.
  - Exact paise maths, round-off and the amount in words.
  - Numbering like `INV/2026-27/0001`, restarting each financial year.
  - Drafts, issuing, printing or saving as PDF, converting a quote to an invoice, and cancelling.
- **Getting paid:**
  - Each invoice has a public payment page with a UPI QR code (any UPI app) and bank details.
  - Customers report their UTR, and a manager confirms it against the bank statement before the invoice is marked paid.
  - Payments can also be recorded by hand.
  - Invoices and reminders can be emailed with the payment link.
- **Dashboard:** invoiced, collected, outstanding and overdue amounts; money owed by age; GST by rate for the month.
- **Accounts:** password or emailed-code sign-in, password reset, email invites, roles (Owner, Admin, Manager, Agent, Viewer) and an activity log.

## Run it locally

Requires Node 22 and PostgreSQL 16.

```bash
cp .env.example .env          # set DATABASE_URL
npm install
npm run db:migrate
npm run db:seed               # optional demo data
npm run dev                   # http://localhost:3000
```

Demo login: `demo@oneseven.local` / `demo12345` (owner). The demo also has `priya@oneseven.local` (manager) and `rahul@oneseven.local` (agent), each with the same password.

## Settings (`.env`)

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `APP_URL` | Public address used in email and payment links |
| `SMTP_URL`, `MAIL_FROM` | Email delivery. If `SMTP_URL` is empty, emails are logged and stored in the `OutboundEmail` table instead of being sent |

## Tests

```bash
npm run test:unit   # GST maths: tax splits, rounding, financial year, amount in words, GSTIN, UPI link
npm run test:e2e    # browser tests; app running on :3000 with demo data seeded
```

## Deploy

`render.yaml` deploys a Singapore web service and a PostgreSQL 16 database on Render (**New → Blueprint**). `npm run start:prod` applies migrations, loads demo data once if `SEED_DEMO=1`, and starts the app. `/api/health` reports status. A `Dockerfile` is included for other hosts. See `docs/DEPLOY.md`.

## Not included yet

- Automatic payment confirmation, cards and UPI AutoPay. These need an RBI-authorised payment aggregator (e.g. Razorpay or Cashfree).
- Recurring invoices.
- Bank-statement matching.
- E-invoicing (IRN) for businesses above the turnover threshold.
