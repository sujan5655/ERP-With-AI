# Retail ERP

![alt text](image.png)![alt text](image-1.png)
A multi-branch retail ERP: catalog, multi-warehouse inventory with weighted-average costing, purchasing with partial goods receipt, VAT invoicing with credit control, customer and supplier payments, reporting, role-based access, audit trail, scheduled alerts and an AI assistant that answers questions from live data.

**Stack:** Django 6 · Django REST Framework · PostgreSQL · Redis · Celery (worker + beat) · React 19 · TypeScript · Redux Toolkit Query · Tailwind CSS 4 · Recharts · Docker · nginx

---

## What it does

| Area               | Features                                                                                                                                                                                                                    |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sales**          | Quotations → tax invoices (`INV-2026-00001`), line discounts, 13% VAT, due dates from customer payment terms, credit-limit check, stock check, invoice cancellation with automatic restock, printable invoices              |
| **Purchasing**     | Purchase orders (`PO-…`) with draft → ordered → partially received → received flow, partial goods receipts, supplier bills and payments, auto-drafted reorder POs                                                           |
| **Inventory**      | Stock per warehouse, weighted-average cost, stock ledger with running balance, transfers between warehouses (cost travels with stock), adjustments with reasons and value impact, bin locations, reorder planner            |
| **Payments**       | Customer receipts and supplier payments (cash, bank, card, cheque, eSewa, Khalti, Fonepay), void with reason, payment status on every document                                                                              |
| **Reports**        | Sales summary, product performance, sales by customer / category / branch, gross profit by month, inventory valuation, low stock, receivables aging, payables, purchases, VAT summary — all with CSV export                 |
| **Dashboard**      | Month-to-date sales and profit vs last month, receivables and overdue, inventory value, 30-day trend, branch comparison, top products, low stock, incoming purchase orders                                                  |
| **Administration** | Users with six roles and a per-module read/write matrix, company profile used on invoices, full audit log with before/after values, notifications                                                                           |
| **Automation**     | Celery beat scans low stock every 30 min and overdue invoices every morning; low-stock alerts also fire the moment a sale drops stock below the reorder level                                                               |
| **AI assistant**   | Asks the ERP (sales, products, branches, stock, receivables, inventory value, customer lookup) through tool calls and can draft reorder POs. Works out of the box with built-in analytics; set `GROQ_API_KEY` to use an LLM |

### Business rules worth knowing

- Stock changes only through movements (purchase receipt, sale, return, transfer, adjustment); every movement records unit cost and balance after.
- Invoices capture the average cost at the moment of sale, so gross profit is exact even when purchase prices change later.
- An invoice cannot be issued if any line exceeds stock in the chosen warehouse, or if it would push a credit customer over their limit.
- Paid invoices and bills cannot be cancelled until their payments are voided.
- Records referenced by transactions cannot be deleted (HTTP 409); deactivate them instead.
- Document numbers are gap-free per year and safe under concurrency (row-locked sequence table).

### Roles

| Module           | Super/Company admin | Branch manager | Warehouse manager | Sales staff | Accountant |
| ---------------- | ------------------- | -------------- | ----------------- | ----------- | ---------- |
| Sales, customers | rw                  | rw             | r                 | rw          | r          |
| Payments         | rw                  | rw             | –                 | rw          | rw         |
| Purchasing       | rw                  | rw             | rw                | –           | r          |
| Inventory        | rw                  | rw             | rw                | r           | r          |
| Catalog          | rw                  | rw             | r                 | r           | r          |
| Reports          | rw                  | r              | r                 | –           | r          |
| Users            | rw                  | r              | –                 | –           | –          |
| Audit log        | rw                  | r              | –                 | –           | r          |

The matrix lives in `backend/core/permissions.py` and is sent to the frontend through `/api/auth/me/`, so menus and buttons always match what the API allows.

---

## Quick start with Docker (recommended)

Requirements: Docker with Compose v2.

```bash
cp .env.example .env
# edit .env: SECRET_KEY, POSTGRES_PASSWORD, DJANGO_SUPERUSER_*, ALLOWED_HOSTS
# optional: SEED_DEMO_DATA=true and SHOW_DEMO_LOGIN=true to explore with demo data
docker compose up -d --build
```

Open <http://localhost>. The first start runs migrations, creates the admin from `DJANGO_SUPERUSER_EMAIL` / `DJANGO_SUPERUSER_PASSWORD`, and (if enabled) loads the demo data.

| URL            | What                            |
| -------------- | ------------------------------- |
| `/`            | The application                 |
| `/api/docs/`   | Swagger / OpenAPI documentation |
| `/admin/`      | Django admin (super admins)     |
| `/api/health/` | Health check (used by Docker)   |

### Demo data

`SEED_DEMO_DATA=true` (or `python manage.py seed_demo`) loads _Sagarmatha Electronics_: 3 branches (Kathmandu, Pokhara, Belbari), 4 warehouses, 40 products, 5 suppliers, 31 customers and four months of purchases, receipts, transfers, sales, payments and adjustments.

All demo users share the password `Demo@12345`:

| Email                        | Role                       |
| ---------------------------- | -------------------------- |
| admin@retailerp.com.np       | Super admin                |
| manager.ktm@retailerp.com.np | Branch manager (Kathmandu) |
| warehouse@retailerp.com.np   | Warehouse manager          |
| sales@retailerp.com.np       | Sales staff                |
| accounts@retailerp.com.np    | Accountant                 |

Turn `SEED_DEMO_DATA` and `SHOW_DEMO_LOGIN` off for a real deployment.

---

## Deploying to a server (Ubuntu VPS)

1. Install Docker: `curl -fsSL https://get.docker.com | sh`
2. Copy the project to the server (e.g. `git clone`), then `cp .env.example .env` and fill it in:
   - `SECRET_KEY` — `python3 -c "import secrets; print(secrets.token_urlsafe(50))"`
   - `ALLOWED_HOSTS`, `CSRF_TRUSTED_ORIGINS`, `CORS_ALLOWED_ORIGINS` — your domain
   - strong `POSTGRES_PASSWORD` and `DJANGO_SUPERUSER_PASSWORD`
3. `docker compose up -d --build`
4. **HTTPS** (automatic Let's Encrypt via Caddy): point your domain's DNS at the server, put the domain in `Caddyfile`, set `HTTP_PORT=8080` and `USE_HTTPS=True` in `.env`, then
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.https.yml up -d --build
   ```

Services: `frontend` (nginx serving the React build and proxying `/api`, `/admin`, `/static`), `backend` (gunicorn), `worker` and `beat` (Celery), `db` (PostgreSQL 17), `redis`. Uploaded images are stored in the `media` volume.

**Operations**

```bash
make logs                     # follow backend/worker/beat logs
make backup                   # gzip pg_dump into ./backups
docker compose pull && docker compose up -d --build   # update
docker compose exec backend python manage.py createsuperuser
```

Restore a backup: `gunzip -c backups/FILE.sql.gz | docker compose exec -T db psql -U $POSTGRES_USER $POSTGRES_DB`.

---

## Local development

```bash
# 1. Databases
docker compose -f docker-compose.dev.yml up -d      # Postgres on 5436, Redis on 6384

# 2. Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py seed_demo          # optional demo data
python manage.py runserver          # http://127.0.0.1:8000

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                         # http://localhost:5173 — /api is proxied to Django
```

`CELERY_TASK_ALWAYS_EAGER=True` in `backend/.env` runs background tasks inline, so you don't need a worker during development. To run the scheduler locally: `celery -A config worker -l info` and `celery -A config beat -l info`.

### Tests

```bash
cd backend && python manage.py test tests
```

The suite covers login and permissions, weighted-average costing, partial receipts, invoicing and stock checks, credit limits, payments/voids/cancellations, transfers and adjustments, low-stock alerts and reorder drafting, every report, the dashboard, the AI assistant fallback and audit logging. CI (`.github/workflows/ci.yml`) runs the tests against PostgreSQL and builds the frontend.

---

## Configuration

| Variable                                                          | Default                         | Purpose                                                               |
| ----------------------------------------------------------------- | ------------------------------- | --------------------------------------------------------------------- |
| `SECRET_KEY`                                                      | — (required when `DEBUG=False`) | Django secret                                                         |
| `DEBUG`                                                           | `False`                         | Never `True` in production                                            |
| `DATABASE_URL`                                                    | —                               | Overrides the `DB_*` variables                                        |
| `REDIS_URL`                                                       | —                               | Celery broker and cache                                               |
| `ALLOWED_HOSTS` / `CSRF_TRUSTED_ORIGINS` / `CORS_ALLOWED_ORIGINS` | localhost                       | Comma-separated                                                       |
| `USE_HTTPS`                                                       | `False`                         | Secure cookies and HSTS                                               |
| `TIME_ZONE`                                                       | `Asia/Kathmandu`                | Business day boundaries for reports                                   |
| `JWT_ACCESS_MINUTES` / `JWT_REFRESH_DAYS`                         | 30 / 7                          | Token lifetimes (refresh tokens rotate and are blacklisted on logout) |
| `GROQ_API_KEY` / `GROQ_MODEL`                                     | empty / `openai/gpt-oss-20b`    | Optional LLM for the assistant                                        |
| `SEED_DEMO_DATA`                                                  | `false`                         | Load demo data on first start                                         |
| `GUNICORN_WORKERS`                                                | 3                               | Web workers                                                           |

---

## Project layout

```
backend/
  config/          settings, urls, celery
  core/            permissions matrix, pagination, error format, document numbering, seed/admin commands
  accounts/        users, JWT auth, roles
  companies/       company profile, branches
  warehouses/      warehouses
  products/        categories, brands, products
  inventory/       stock, movements, transfers, adjustments  (services.py = all stock logic)
  suppliers/  purchasing/      suppliers, purchase orders, receipts
  customers/  sales/           customers, quotations/invoices
  payments/        customer receipts, supplier payments
  reports/         analytics.py (shared queries) + report endpoints
  dashboard/  notifications/  audit_logs/  ai_assistant/
  tests/
frontend/
  src/services/api.ts       RTK Query with token refresh
  src/components/           layout, tables, forms, documents
  src/pages/                one folder per module
```

## API overview

All endpoints are under `/api/` and use JWT (`Authorization: Bearer <access>`). Lists support `?search=`, `?ordering=`, `?page=`, `?page_size=` and field filters. Full schema at `/api/docs/`.

```
POST auth/login/  auth/token/refresh/  auth/logout/      GET/PATCH auth/me/
     auth/users/                       company/profile/  company/branches/  warehouses/
     catalog/products/  catalog/categories/  catalog/brands/
     inventory/stock/   inventory/stock/reorder-suggestions/   POST inventory/stock/generate-reorder-pos/
     inventory/movements/  inventory/transfers/  inventory/adjustments/
     suppliers/  customers/
     purchasing/orders/  POST …/{id}/confirm/  …/{id}/receive/  …/{id}/cancel/
     sales/orders/       POST …/{id}/confirm/  …/{id}/cancel/
     payments/received/  payments/supplier/   POST …/{id}/void/
     dashboard/  reports/  reports/{key}/?start_date&end_date&export=csv
     notifications/  audit-logs/  ai/chat/  ai/conversations/
```
