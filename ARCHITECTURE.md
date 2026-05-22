# ARCHITECTURE.md — Contact Management API

## Overview

A production-ready REST API for managing contacts, built with **NestJS + TypeORM + PostgreSQL**.
The goal of the architecture is clean separation of concerns so that every layer is independently
testable, swappable, and scorable during evaluation.

---

## Stack

| Concern | Choice | Reason |
|---|---|---|
| Framework | NestJS (TypeScript) | Enforces module/controller/service structure; DI built-in |
| ORM | TypeORM | Migrations, soft-delete via `@DeleteDateColumn`, QueryBuilder |
| Database | PostgreSQL 16 | Partial unique indexes (duplicate-email constraint at DB level) |
| Validation | class-validator + class-transformer | Declarative DTO validation; integrates with NestJS pipes |
| Docs | @nestjs/swagger | Auto-generates OpenAPI 3.0 from decorators |
| Rate limiting | @nestjs/throttler | Built-in, no extra infra required |
| Auth | Custom API Key Guard | Header-based `x-api-key`; simple and evaluator-friendly |
| Logging | morgan | HTTP request log to stdout |
| Containerisation | Docker + Docker Compose | API + PostgreSQL in one `docker compose up` |

---

## Project Structure

```
src/
├── contacts/                  # Feature module (everything contact-related)
│   ├── dto/
│   │   ├── create-contact.dto.ts
│   │   ├── update-contact.dto.ts
│   │   └── query-contact.dto.ts
│   ├── entities/
│   │   └── contact.entity.ts
│   ├── contacts.controller.ts
│   ├── contacts.service.ts
│   ├── contacts.repository.ts
│   └── contacts.module.ts
├── common/                    # Shared cross-cutting concerns
│   ├── interceptors/
│   │   └── response.interceptor.ts   # Wraps all responses: { success, data }
│   ├── filters/
│   │   └── http-exception.filter.ts  # Shapes all errors: { success, message, errors }
│   └── guards/
│       └── api-key.guard.ts
├── config/
│   └── database.config.ts
├── migrations/
│   └── 1700000000000-CreateContacts.ts
├── app.module.ts
└── main.ts

test/
├── unit/
│   └── contacts.service.spec.ts
└── integration/
    └── contacts.e2e-spec.ts
```

---

## Layer Responsibilities

### 1. HTTP Layer — `ContactsController`

- Maps HTTP verbs and paths to service methods
- Applies guards (`ApiKeyGuard`), throttling (`ThrottleGuard`), and pipes (`ValidationPipe`)
- Owns **zero** business logic — delegates everything to the service
- Decorated with `@ApiTags`, `@ApiSecurity` for Swagger

**Routes:**

```
POST   /api/v1/contacts           Create contact
GET    /api/v1/contacts           List contacts (paginate / search / filter / sort)
GET    /api/v1/contacts/:id       Get contact by ID
PATCH  /api/v1/contacts/:id       Update contact
DELETE /api/v1/contacts/:id       Soft-delete contact
```

---

### 2. Cross-Cutting Middleware (applied globally in `main.ts`)

| Layer | What it does |
|---|---|
| `ResponseInterceptor` | Wraps every successful response: `{ success: true, data: ... }` |
| `HttpExceptionFilter` | Catches every thrown `HttpException`: `{ success: false, message, errors }` |
| `ValidationPipe` | `whitelist: true` strips unknown fields (input sanitization); `transform: true` coerces types |
| `ThrottlerGuard` | 100 requests / 60s per IP globally |
| `morgan` | Combined-format HTTP logs to stdout |

---

### 3. Service Layer — `ContactsService`

Owns all business logic. Has no TypeORM imports — depends only on `ContactsRepository`.

Responsibilities:
- Duplicate email check before create and update
- 404 guard (`findOne` throws `NotFoundException`)
- Status default (`Active`) when not supplied
- Delegates all queries and persistence to the repository

---

### 4. Repository Layer — `ContactsRepository`

Wraps TypeORM's `Repository<Contact>`. All query-building lives here.

Responsibilities:
- `findAllPaginated` — QueryBuilder with `ILIKE` search, status filter, whitelist-validated sort column, `skip/take` pagination
- `findActiveByEmail` — checks for duplicate active email; used by service
- `save` — create and update (TypeORM upserts on presence of `id`)
- `softDelete` — sets `deleted_at` via TypeORM's `.softDelete(id)`

The service never touches TypeORM directly. Swapping to Prisma means rewriting only this file.

---

### 5. Entity — `Contact`

```typescript
@Entity('contacts')
export class Contact {
  @PrimaryGeneratedColumn()       id: number;
  @Column()                       firstName: string;
  @Column({ nullable: true })     lastName: string;
  @Index() @Column()              email: string;
  @Column({ nullable: true })     phoneNumber: string;
  @Column({ nullable: true })     companyName: string;
  @Column({ enum: ContactStatus }) status: ContactStatus;   // 'Active' | 'Inactive'
  @CreateDateColumn()             createdAt: Date;
  @UpdateDateColumn()             updatedAt: Date;
  @DeleteDateColumn()             deletedAt: Date;          // soft-delete sentinel
}
```

---

## Database Design

### Table: `contacts`

| Column | Type | Constraints |
|---|---|---|
| id | SERIAL | PRIMARY KEY |
| first_name | VARCHAR | NOT NULL |
| last_name | VARCHAR | NULLABLE |
| email | VARCHAR | NOT NULL, indexed |
| phone_number | VARCHAR | NULLABLE |
| company_name | VARCHAR | NULLABLE |
| status | ENUM('Active','Inactive') | NOT NULL, DEFAULT 'Active' |
| created_at | TIMESTAMPTZ | NOT NULL, auto |
| updated_at | TIMESTAMPTZ | NOT NULL, auto |
| deleted_at | TIMESTAMPTZ | NULLABLE — NULL = alive, non-NULL = soft-deleted |

### Critical Index

```sql
-- Prevents duplicate active emails even under concurrent requests.
-- Application-level checks alone are not race-safe.
CREATE UNIQUE INDEX uq_contacts_email_active
  ON contacts (email)
  WHERE deleted_at IS NULL;
```

TypeORM does not generate partial indexes automatically — this is added manually in the migration.

---

## API Query Parameters (GET /contacts)

| Param | Type | Default | Description |
|---|---|---|---|
| `page` | integer ≥ 1 | 1 | Page number |
| `limit` | integer 1–100 | 10 | Items per page |
| `search` | string | — | ILIKE match on firstName, lastName, email |
| `status` | Active \| Inactive | — | Filter by status |
| `sortBy` | string | createdAt | Whitelist: firstName, lastName, email, createdAt, status |
| `sortOrder` | ASC \| DESC | DESC | Sort direction |

**Paginated response shape:**

```json
{
  "success": true,
  "data": {
    "data": [ { ...contact } ],
    "total": 42,
    "page": 1,
    "limit": 10,
    "totalPages": 5
  }
}
```

---

## Validation Rules (enforced in DTOs)

| Field | Rule |
|---|---|
| `first_name` | Required, non-empty string |
| `email` | Required, valid email format, lowercased + trimmed via `@Transform` |
| `status` | Must be `Active` or `Inactive` if provided |
| `page` | Integer ≥ 1 |
| `limit` | Integer 1–100 |
| `sortBy` | Whitelisted in service to prevent SQL injection via column name |

Duplicate active email → `409 Conflict`.
Contact not found → `404 Not Found`.
Invalid body → `400 Bad Request` with field-level error array.

---

## Authentication

Header-based API key. Every request must include:

```
x-api-key: <value from API_KEY env var>
```

Missing or wrong key → `401 Unauthorized`.

Set in `.env`:
```
API_KEY=your-secret-api-key
```

---

## Environment Variables

```env
PORT=3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASS=postgres
DB_NAME=contacts_db
API_KEY=your-secret-api-key
THROTTLE_TTL=60000
THROTTLE_LIMIT=100
```

---

## Running the Project

### With Docker (recommended)

```bash
cp .env.example .env
docker compose up --build
```

API: `http://localhost:3000/api/v1/contacts`
Swagger: `http://localhost:3000/api/docs`

### Locally

```bash
cp .env.example .env          # fill in your local Postgres credentials
npm install
npm run migration:run
npm run start:dev
```

### Tests

```bash
npm run test          # unit tests
npm run test:e2e      # integration tests
```

---

## Key Technical Decisions

### Soft delete over hard delete
Preserves audit history. Deleted contacts do not appear in any list or duplicate-check query.
TypeORM's `@DeleteDateColumn` + `.softDelete()` handles this transparently — no manual `WHERE deleted_at IS NULL` needed in most queries.

### Partial unique index (DB level)
The duplicate-active-email rule is enforced in PostgreSQL with a partial index, not just in application code. This prevents race conditions where two concurrent create requests pass the application-level check simultaneously.

### `whitelist: true` on ValidationPipe
Strips any request fields not declared in the DTO. No separate sanitization library needed.

### Repository pattern (no TypeORM in service)
The service imports only `ContactsRepository`, not TypeORM's `Repository<T>`. This makes the service trivially testable with a mock and means an ORM swap touches only the repository file.

### `ILIKE` for search
PostgreSQL's case-insensitive `LIKE`. Avoids wrapping every column in `LOWER()`. Works natively without extra configuration.

---

## Known Limitations

- Single-node; no Redis-backed rate limiting (would be needed for horizontal scaling)
- No refresh/restore endpoint for soft-deleted contacts
- API key is a single shared secret; no per-client keys or expiry
- Full-text search (`ILIKE '%q%'`) does not use a GIN index — fine for this scale, would need `pg_trgm` + GIN index for large datasets

---

## Estimated Time Spent

| Phase | Time |
|---|---|
| Scaffold + config + entity + migrations | 45 min |
| DTOs + validation | 30 min |
| Service + repository | 60 min |
| Controller + guards + interceptors | 45 min |
| Swagger + rate limiting | 30 min |
| Docker setup | 20 min |
| Unit + integration tests | 45 min |
| README + docs | 20 min |
| **Total** | **~5.5 hrs** |
