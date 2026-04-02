# Finance Data Processing and Access Control Backend

A backend implementation for a finance dashboard system with role-based access control, financial record processing, summary analytics, validation, and abuse protection.

## Assignment Coverage

This project implements all core requirements from the assignment:

1. **User and Role Management**
- Create, list, view, update, and delete users
- Role assignment (`viewer`, `analyst`, `admin`)
- Active/inactive user status management
- Role-based action restrictions

2. **Financial Records Management**
- Create, list, view, update, and delete financial records (soft delete)
- Fields: amount, type, category, date, notes
- Filtering by date, category, type, amount range
- Pagination, search, and sorting support

3. **Dashboard Summary APIs**
- Total income
- Total expenses
- Net balance
- Category-wise totals
- Recent activity
- Monthly trends

4. **Access Control Logic**
- Middleware-based RBAC enforcement across endpoints
- Viewer/Analyst/Admin behavior clearly separated

5. **Validation and Error Handling**
- Input validation for all create/update/filter requests
- Structured error responses
- Correct HTTP status codes for invalid/forbidden/conflict states

6. **Data Persistence**
- SQLite-based persistence using built-in `node:sqlite`
- Auto-fallback to in-memory mode in restricted environments

## Additional Enhancements Included

- Token-based authentication (Bearer token)
- Pagination on record and audit listing endpoints
- Search and sorting for `GET /api/records`
- Soft delete for records
- Audit logs (who did what, when) for user/record create/update/delete
- Rate limiting for login and write endpoints
- Integration-style test suite

## Tech Stack

- **Runtime:** Node.js (`v24+`)
- **HTTP:** Native `http` module (no external framework)
- **Database:** SQLite via built-in `node:sqlite`
- **Auth:** HMAC-signed bearer tokens
- **Testing:** Built-in `node:test`

## Role Access Matrix

- **viewer**
  - Can: view dashboard summary
  - Cannot: view raw records, write records, manage users
- **analyst**
  - Can: view records, view dashboard summary
  - Cannot: write records, manage users
- **admin**
  - Can: full user management, full record management, dashboard access, audit log access

## Project Structure

```txt
src/
  app.js
  server.js
  config.js
  constants.js
  db.js
  lib/
    errors.js
    http.js
    passwords.js
    router.js
    tokens.js
    validators.js
  middleware/
    auth.js
    rate-limit.js
  routes/
    auth-routes.js
    audit-routes.js
    dashboard-routes.js
    record-routes.js
    user-routes.js
  services/
    audit-service.js
    dashboard-service.js
    record-service.js
    user-service.js
test/
  api.test.js
```

## Setup and Run

### Prerequisites

- Node.js `v24+`

### Install

No external dependencies are required.

### Start the server

```bash
npm start
```

Default server URL:

- `http://localhost:3000`

### Run tests

```bash
npm test
```

## Environment Variables

All variables are optional.

- `PORT` (default: `3000`)
- `DB_FILE` (default: `./data/finance.db`)
- `TOKEN_SECRET` (default: `change-this-secret-for-production`)
- `TOKEN_TTL_HOURS` (default: `12`)
- `REQUEST_BODY_LIMIT_KB` (default: `256`)
- `LOGIN_RATE_LIMIT_MAX_REQUESTS` (default: `5`)
- `LOGIN_RATE_LIMIT_WINDOW_MINUTES` (default: `15`)
- `WRITE_RATE_LIMIT_MAX_REQUESTS` (default: `60`)
- `WRITE_RATE_LIMIT_WINDOW_MINUTES` (default: `1`)
- `DEFAULT_ADMIN_NAME` (default: `Finance Admin`)
- `DEFAULT_ADMIN_EMAIL` (default: `admin@finance.local`)
- `DEFAULT_ADMIN_PASSWORD` (default: `Admin@123`)

## Authentication

Use bearer token authentication for protected APIs.

1. Login via `POST /api/auth/login`
2. Use returned token in headers:

```txt
Authorization: Bearer <token>
```

## API Endpoints

### Health

- `GET /health`

### Auth

- `POST /api/auth/login`

Request body:

```json
{
  "email": "admin@finance.local",
  "password": "Admin@123"
}
```

### Users (Admin only)

- `GET /api/users`
- `GET /api/users/:id`
- `POST /api/users`
- `PATCH /api/users/:id`
- `DELETE /api/users/:id`

Delete notes:

- Self-delete is blocked
- User deletion is blocked if records reference that user (`409` conflict)
- Use `status: inactive` when deletion is not allowed

### Financial Records

- `GET /api/records` (analyst, admin)
- `GET /api/records/:id` (analyst, admin)
- `POST /api/records` (admin)
- `PATCH /api/records/:id` (admin)
- `DELETE /api/records/:id` (admin)

Record create body:

```json
{
  "amount": 1200.75,
  "type": "income",
  "category": "Salary",
  "date": "2026-04-01",
  "notes": "April salary"
}
```

`GET /api/records` query params:

- `type=income|expense`
- `category=...`
- `fromDate=YYYY-MM-DD`
- `toDate=YYYY-MM-DD`
- `minAmount=...`
- `maxAmount=...`
- `search=<text>` (matches category, notes, type)
- `sortBy=date|amount|category|type|createdAt` (default `date`)
- `sortOrder=asc|desc` (default `desc`)
- `page=1`
- `pageSize=20`

### Dashboard

- `GET /api/dashboard/summary` (viewer, analyst, admin)

Optional query params:

- `fromDate=YYYY-MM-DD`
- `toDate=YYYY-MM-DD`
- `trendMonths=1..24` (default `6`)
- `recentLimit=1..50` (default `10`)

### Audit Logs (Admin only)

- `GET /api/audit-logs`

Query params:

- `action=create|update|delete`
- `resourceType=user|record`
- `actorUserId=<user-id>`
- `page=1`
- `pageSize=20`

## Rate Limiting

Implemented abuse protection:

- **Login limiter:** applied to `POST /api/auth/login` by client IP
- **Write limiter:** applied to protected write endpoints (`POST`, `PATCH`, `DELETE`) by authenticated user

Rate-limit responses:

- Status: `429`
- Error code: `RATE_LIMIT_EXCEEDED`
- Headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, `Retry-After`

## Error Response Format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "role must be one of: viewer, analyst, admin"
  }
}
```

## Testing Status

Integration tests verify:

- RBAC behavior
- Record processing and summary totals
- User deletion behavior
- Search and sorting
- Audit log capture
- Login and write rate limiting

Current status: **all tests passing**.

## Assumptions and Tradeoffs

- Token authentication is intentionally lightweight for assignment scope.
- Records are soft-deleted for safer data handling.
- User deletion is restricted when records reference that user to preserve integrity.
- API docs are README-based (no Swagger dependency) to keep setup minimal.
- In sandboxed/restricted file environments, DB automatically falls back to in-memory mode.

## Quick Evaluator Flow

1. Login as default admin (`admin@finance.local` / `Admin@123`)
2. Create analyst/viewer users
3. Create records as admin
4. Verify analyst can read records but cannot write
5. Verify viewer can access summary but cannot access records
6. Check audit logs via `GET /api/audit-logs`
7. Trigger repeated logins/writes to observe rate limiting
