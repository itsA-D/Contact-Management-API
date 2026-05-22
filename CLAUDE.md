# CLAUDE.md — Contact Management API

This file is the single source of truth for any AI assistant (Cursor, Claude, Copilot) working
in this codebase. Read this before writing or editing any code.

---

## What this project is

A **Contact Management REST API** built with NestJS + TypeORM + PostgreSQL.
It is a backend-only service — no frontend. The primary evaluation criteria are
clean architecture, validation handling, error consistency, and code quality.

---

## Non-negotiable rules

1. **Never put business logic in the controller.** Controllers only map HTTP → service call.
2. **Never import TypeORM's `Repository<T>` in the service.** All DB access goes through `ContactsRepository`.
3. **All responses must go through the interceptor.** Success: `{ success: true, data }`. Error: `{ success: false, message, errors }`. Never call `res.json()` manually.
4. **Throw NestJS exceptions, not raw errors.** Use `NotFoundException`, `ConflictException`, `BadRequestException` from `@nestjs/common`.
5. **Never bypass `ValidationPipe`.** All input is validated via DTO decorators. Do not manually validate fields in the service.
6. **Soft delete only.** Never call `.delete()` or `.remove()` on the TypeORM repo. Always use `.softDelete()`.
7. **Emails are always stored lowercase.** The DTO uses `@Transform(({ value }) => value?.toLowerCase().trim())`. Do not store raw user input.

---

## Architecture in one sentence per layer

- **Controller** — HTTP routing, guards, pipes. Zero logic.
- **Service** — Business rules: duplicate check, 404 guard, default status. No TypeORM.
- **Repository** — All TypeORM and QueryBuilder code. No business logic.
- **Entity** — DB schema only. No methods.
- **DTO** — Input shape + validation decorators. One DTO per operation.
- **Common** — Interceptors, filters, guards shared across all modules.

---

## File map

```
src/
├── contacts/
│   ├── dto/
│   │   ├── create-contact.dto.ts     # POST body
│   │   ├── update-contact.dto.ts     # PATCH body (all fields optional)
│   │   └── query-contact.dto.ts      # GET query params: page, limit, search, status, sortBy, sortOrder
│   ├── entities/
│   │   └── contact.entity.ts         # TypeORM entity, soft-delete via @DeleteDateColumn
│   ├── contacts.controller.ts        # 5 routes
│   ├── contacts.service.ts           # Business logic
│   ├── contacts.repository.ts        # QueryBuilder, pagination, soft-delete
│   └── contacts.module.ts
├── common/
│   ├── interceptors/
│   │   └── response.interceptor.ts   # { success: true, data }
│   ├── filters/
│   │   └── http-exception.filter.ts  # { success: false, message, errors }
│   └── guards/
│       └── api-key.guard.ts          # Reads x-api-key header vs API_KEY env var
├── config/
│   └── database.config.ts
├── migrations/
│   └── 1700000000000-CreateContacts.ts  # includes partial unique index on email WHERE deleted_at IS NULL
├── app.module.ts
└── main.ts                           # ValidationPipe, interceptor, filter, Swagger, morgan all registered here
```

---

## Entity reference

```typescript
// contact.entity.ts — canonical field names
id          number        PrimaryGeneratedColumn
firstName   string        @Column({ name: 'first_name' })
lastName    string        @Column({ name: 'last_name', nullable: true })
email       string        @Index() @Column()
phoneNumber string        @Column({ name: 'phone_number', nullable: true })
companyName string        @Column({ name: 'company_name', nullable: true })
status      ContactStatus @Column({ type: 'enum', default: ContactStatus.ACTIVE })
createdAt   Date          @CreateDateColumn
updatedAt   Date          @UpdateDateColumn
deletedAt   Date          @DeleteDateColumn  ← soft delete sentinel
```

`ContactStatus` enum: `Active` | `Inactive`

---

## Response contracts

### Success (any 2xx)
```json
{ "success": true, "data": { ...payload } }
```

### Paginated list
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

### Error (any 4xx / 5xx)
```json
{ "success": false, "message": "Human-readable message", "errors": [] }
```

---

## HTTP status codes used

| Scenario | Code |
|---|---|
| Contact created | 201 |
| List / get / update / delete success | 200 |
| Validation failure | 400 |
| Missing / wrong API key | 401 |
| Duplicate active email | 409 |
| Contact not found | 404 |
| Rate limit exceeded | 429 |

---

## Query params — GET /api/v1/contacts

| Param | Type | Default | Notes |
|---|---|---|---|
| page | int ≥ 1 | 1 | |
| limit | int 1–100 | 10 | |
| search | string | — | ILIKE on firstName, lastName, email |
| status | Active \| Inactive | — | |
| sortBy | string | createdAt | Whitelisted: firstName, lastName, email, createdAt, status |
| sortOrder | ASC \| DESC | DESC | |

---

## Environment variables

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

All consumed via `@nestjs/config`. Never hardcode values.

---

## Authentication

Every request requires:
```
x-api-key: <API_KEY>
```
Guard: `src/common/guards/api-key.guard.ts`
Applied at controller level via `@UseGuards(ApiKeyGuard)`.

---

## Validation rules (enforced in DTOs, do not re-implement in service)

- `firstName` — required, non-empty string
- `email` — required, valid format, auto-lowercased
- `status` — `Active` or `Inactive` only; defaults to `Active` in service if omitted
- `page` — integer ≥ 1
- `limit` — integer between 1 and 100
- `sortBy` — whitelisted in repository (prevents SQL injection via column name)
- Duplicate active email → throw `ConflictException`

---

## Key patterns to follow when adding code

### Adding a new field to Contact
1. Add column to `contact.entity.ts`
2. Add field to `create-contact.dto.ts` and `update-contact.dto.ts` with validators
3. Generate and run a new migration — never use `synchronize: true` in production
4. Update Swagger decorators (`@ApiProperty`)

### Adding a new endpoint
1. Add method to `contacts.service.ts` (business logic)
2. Add method to `contacts.repository.ts` if DB query needed
3. Add route to `contacts.controller.ts` with guard + pipe
4. Add DTO if new input shape required
5. Write unit test for the service method

### Adding a filter to GET /contacts
1. Add optional field to `query-contact.dto.ts` with `@IsOptional()`
2. Add `.andWhere()` clause to `findAllPaginated` in `contacts.repository.ts`
3. Do not touch the service or controller

---

## Testing conventions

- Unit tests live in `test/unit/` — mock `ContactsRepository` with `jest.fn()`
- Integration tests live in `test/integration/` — use `supertest` against the full NestJS app
- Test file names: `<module>.service.spec.ts`, `<module>.e2e-spec.ts`
- Every service method that throws should have a test asserting the exception type

---

## What not to do

- Do not use `synchronize: true` in TypeORM config — use migrations only
- Do not call `res.json()` in controllers — return plain objects, let the interceptor wrap them
- Do not add `try/catch` in controllers — let the global exception filter handle it
- Do not add `console.log` — use NestJS `Logger` if logging is needed
- Do not import `ContactsService` into the repository
- Do not add new npm packages without checking if NestJS already provides the functionality
