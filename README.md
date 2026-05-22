# Contact Management API

Production-ready REST API for managing contacts, built with NestJS, TypeORM, and PostgreSQL.

## Overview

This project was built for the Adcanopus backend assignment. It provides a clean, modular contact management API with validation, pagination, search, filtering, sorting, soft delete, Swagger docs, API key protection, rate limiting, and Docker support.

Base URL:

```txt
http://localhost:3000
```

Swagger:

```txt
http://localhost:3000/api/docs
```

## Features Completed

- Create, list, view, update, and soft-delete contacts
- Duplicate active email protection
- Request validation with `class-validator`
- Consistent success and error response shapes
- Pagination, search, filtering, and sorting
- API key authentication via `x-api-key`
- Global rate limiting
- Swagger / OpenAPI documentation
- PostgreSQL migration for schema creation
- Dockerfile and Docker Compose setup
- Unit tests for service logic
- Request logging with `morgan`
- Input sanitization through global validation pipe

## Tech Stack

- Node.js
- NestJS
- TypeScript
- PostgreSQL
- TypeORM
- Swagger
- Docker

## Project Structure

```txt
src/
  app.module.ts
  data-source.ts
  main.ts
  config/
    database.config.ts
  common/
    filters/
      all-exceptions.filter.ts
      http-exception.filter.ts
    guards/
      api-key.guard.ts
    interceptors/
      response.interceptor.ts
  contacts/
    dto/
      create-contact.dto.ts
      query-contact.dto.ts
      update-contact.dto.ts
    entities/
      contact.entity.ts
    contacts.controller.ts
    contacts.service.ts
    contacts.repository.ts
    contacts.module.ts
  migrations/
    1700000000000-CreateContacts.ts

test/
  integration/
    contacts.e2e-spec.ts
  unit/
    contacts.service.spec.ts
```

## Setup

### Prerequisites

- Node.js 20+
- npm
- PostgreSQL 16+ for local setup
- Docker and Docker Compose for containerized setup

### Environment Variables

This project reads configuration from a local `.env` file.

1. Copy the example file:

```powershell
Copy-Item .env.example .env
```

2. Open `.env` and review the values.
3. Choose one setup mode:

- Local PostgreSQL: set `DB_HOST=localhost`
- Docker Compose: keep `DB_HOST=db`

Default `.env.example` contents:

```env
PORT=3000
API_KEY=your-secret-api-key
THROTTLE_TTL=60000
THROTTLE_LIMIT=100
DB_HOST=db
DB_PORT=5432
DB_USER=postgres
DB_PASS=postgres
DB_NAME=contacts_db
```

Important:

- `API_KEY` is required for all contact endpoints.
- The app runs on `http://localhost:3000` by default.
- Swagger is available at `http://localhost:3000/api/docs`.

## Authentication Guide

All contact-related endpoints are protected by an API key.

### 1. Where to find your API key
The API key is defined in your `.env` file under the `API_KEY` variable. 
If you just set up the project, the default value is:
```env
API_KEY=your-secret-api-key
```

### 2. How to use it in Swagger
1. Open [http://localhost:3000/api/docs](http://localhost:3000/api/docs).
2. Click the **Authorize** button (lock icon) at the top right.
3. Paste your API key (e.g., `your-secret-api-key`) into the value field and click **Authorize**.
4. You can now use the "Try it out" feature on any endpoint.

### 3. How to use it in Postman or cURL
Add a custom header to your request:
- **Header Name**: `x-api-key`
- **Header Value**: `your-secret-api-key`

## Running Locally

Use this path if you want to run NestJS directly on your machine and use your own PostgreSQL instance.

### 1. Install dependencies

```bash
npm install
```

### 2. Copy the environment file

Create your local `.env` from the example file:

```powershell
Copy-Item .env.example .env
```

Then open `.env` and set:

```env
DB_HOST=localhost
```

If your PostgreSQL user, password, port, or database name are different, update those values in `.env` too.

### 3. Make sure PostgreSQL is running

Create a database that matches your `.env` values. With the default config, the app expects:

- Database name: `contacts_db`
- Username: `postgres`
- Password: `postgres`
- Host: `localhost`
- Port: `5432`

If your local PostgreSQL uses different credentials, update `.env` before going further.

### 4. Run the database migration

For local development, use the TypeScript migration command:

```bash
npm run migration:run:dev
```

This creates the required contacts table and indexes in your local PostgreSQL database.

### 5. Start the API

Run the NestJS server in watch mode:

```bash
npm run start:dev
```

### 6. Verify the app is running

Open:

- API base URL: `http://localhost:3000`
- Swagger docs: `http://localhost:3000/api/docs`

You can also test an authenticated endpoint by sending the header:

```txt
x-api-key: your-secret-api-key
```

## Running With Docker

Use this path if you want Docker to run both PostgreSQL and the API for you.

### 1. Create the environment file

```powershell
Copy-Item .env.example .env
```

For Docker Compose, keep this value:

```env
DB_HOST=db
```

### 2. Start the containers

```bash
docker compose up --build
```

What this does:

- Builds the NestJS image
- Starts a PostgreSQL 16 container
- Waits for the database health check to pass
- Runs TypeORM migrations automatically inside the API container
- Starts the API on port `3000`

### 3. Verify the app is running

Open:

- API base URL: `http://localhost:3000`
- Swagger docs: `http://localhost:3000/api/docs`

### 4. Stop the containers

```bash
docker compose down
```

If you also want to remove the named database volume and start from a clean state later:

```bash
docker compose down -v
```

## Common Workflow

If you are just evaluating the project, the simplest flow is:

1. Copy `.env.example` to `.env`
2. Choose one mode only:
3. For local mode, set `DB_HOST=localhost`, run `npm install`, `npm run migration:run:dev`, then `npm run start:dev`
4. For Docker mode, keep `DB_HOST=db`, then run `docker compose up --build`
5. Open `http://localhost:3000/api/docs`

## Troubleshooting

- `ECONNREFUSED` or database connection error:
  Check that PostgreSQL is actually running and that `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASS`, and `DB_NAME` match your setup.
- Migrations fail in local mode:
  Make sure you ran `npm install` first and used `npm run migration:run:dev`, not the production migration command.
- Port `3000` is already in use:
  Change `PORT` in `.env` or stop the process already using that port.
- Docker API container exits immediately:
  Inspect logs with `docker compose logs api`; most failures will be caused by invalid `.env` values or PostgreSQL not becoming healthy.
- Docker database data looks stale:
  Run `docker compose down -v` and start again to recreate the database volume from scratch.

## API

All contact endpoints require this header:

```txt
x-api-key: your-secret-api-key
```

### Endpoints

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/contacts` | Create a contact |
| GET | `/api/v1/contacts` | List contacts with pagination, search, filter, and sort |
| GET | `/api/v1/contacts/:id` | Get a contact by ID |
| PATCH | `/api/v1/contacts/:id` | Update a contact |
| DELETE | `/api/v1/contacts/:id` | Soft-delete a contact |

### Create Contact Example

```json
{
  "firstName": "Amit",
  "lastName": "Sharma",
  "email": "amit@example.com",
  "phoneNumber": "+919876543210",
  "companyName": "Acme Corp",
  "status": "Active"
}
```

### Query Parameters

| Param | Type | Default | Description |
|---|---|---|---|
| `page` | integer | `1` | Page number |
| `limit` | integer | `10` | Items per page, max `100` |
| `search` | string | - | Search by first name, last name, or email |
| `status` | `Active` or `Inactive` | - | Filter by status |
| `sortBy` | string | `createdAt` | One of `firstName`, `lastName`, `email`, `createdAt`, `status` |
| `sortOrder` | `ASC` or `DESC` | `DESC` | Sort direction |

### Response Format

Success:

```json
{
  "success": true,
  "data": {
    "id": 1,
    "firstName": "Amit",
    "lastName": "Sharma",
    "email": "amit@example.com"
  }
}
```

Error:

```json
{
  "success": false,
  "message": "Email already exists",
  "errors": []
}
```

## Testing

Run unit tests:

```bash
npm test
```

Build the project:

```bash
npm run build
```

## Technical Decisions

- NestJS was chosen for its clean module structure, DI support, and strong TypeScript integration.
- TypeORM is used for migrations, repository-based data access, and soft delete support.
- PostgreSQL enforces duplicate active email protection at the database level with a partial unique index.
- Global interceptors and exception filters keep the API response shape consistent.
- API key auth keeps the assignment straightforward while still protecting endpoints.
- Soft delete preserves data history while keeping deleted contacts out of normal reads.

## Known Limitations

- Only unit tests are present in the repository; e2e coverage is not included here.
- Authentication uses one shared API key rather than per-client credentials.
- Search uses `ILIKE`, which is fine for this scope but not optimized for very large datasets.
- No restore endpoint exists for soft-deleted contacts.
- Rate limiting is in-process and not distributed across multiple app instances.

## Estimated Time Spent

Approximately 5 to 6 hours.
