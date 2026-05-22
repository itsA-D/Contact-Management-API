# CURSOR_PROMPTS.md — Contact Management API

Short, high-signal prompts for Cursor IDE.
Paste each one into Cursor Chat (Cmd+L) or Composer (Cmd+I).
Always open CLAUDE.md in context before running these.

---

## 0. Bootstrap — run this first

```
Read CLAUDE.md and ARCHITECTURE.md. These are the rules for this codebase.
Acknowledge the layer boundaries, response contracts, and the "what not to do" list.
Do not write any code yet.
```

---

## 1. Scaffold the full project

```
Scaffold a NestJS project for a Contact Management API using the structure
in CLAUDE.md. Create every file listed under "File map" with correct
imports and empty method stubs. Use TypeORM + PostgreSQL. Include:
- contacts module, controller, service, repository
- create/update/query DTOs with class-validator decorators
- Contact entity with soft-delete (@DeleteDateColumn)
- ResponseInterceptor, HttpExceptionFilter, ApiKeyGuard in common/
- app.module.ts wiring ThrottlerModule, ConfigModule, TypeOrmModule
- main.ts registering ValidationPipe (whitelist+transform), interceptor,
  filter, morgan, and Swagger

Do not add business logic yet — stubs only.
```

---

## 2. Implement the Contact entity + migration

```
Implement src/contacts/entities/contact.entity.ts and
src/migrations/1700000000000-CreateContacts.ts.

Entity must have: id, firstName, lastName, email (@Index), phoneNumber,
companyName, status (enum: Active|Inactive, default Active),
createdAt (@CreateDateColumn), updatedAt (@UpdateDateColumn),
deletedAt (@DeleteDateColumn for soft-delete).

Migration must:
1. Create the contacts table with all columns
2. Add a PARTIAL UNIQUE INDEX: CREATE UNIQUE INDEX uq_contacts_email_active
   ON contacts (email) WHERE deleted_at IS NULL;

Use camelCase property names with snake_case DB column names via @Column({ name: '...' }).
```

---

## 3. Implement DTOs with full validation

```
Implement all three DTOs in src/contacts/dto/:

create-contact.dto.ts
- firstName: required string
- lastName: optional string
- email: required, @IsEmail, @Transform to lowercase+trim
- phoneNumber: optional string
- companyName: optional string
- status: optional, @IsEnum(ContactStatus), defaults to Active in service

update-contact.dto.ts
- Same fields as create, all @IsOptional (use PartialType from @nestjs/swagger)

query-contact.dto.ts
- page: optional int ≥ 1, @Type(() => Number), default 1
- limit: optional int 1-100, @Type(() => Number), default 10
- search: optional string
- status: optional @IsEnum(ContactStatus)
- sortBy: optional string, default 'createdAt'
- sortOrder: optional 'ASC'|'DESC', default 'DESC'

Add @ApiProperty / @ApiPropertyOptional decorators on all fields.
```

---

## 4. Implement the repository

```
Implement src/contacts/contacts.repository.ts.

Methods required:
1. findAllPaginated(query: QueryContactDto) — use QueryBuilder.
   - If search: ILIKE on firstName, lastName, email
   - If status: andWhere filter
   - sortBy must be whitelisted against ['firstName','lastName','email','createdAt','status']
     to prevent SQL injection. Fall back to 'createdAt' if not in list.
   - skip((page-1)*limit).take(limit)
   - Return { data, total, page, limit, totalPages }

2. findActiveByEmail(email: string) — finds contact where email matches
   AND status = Active (used for duplicate check)

3. findById(id: number) — simple findOne by id

4. save(contact: Partial<Contact>) — TypeORM repo.save()

5. softDelete(id: number) — TypeORM repo.softDelete()

No business logic here. No exceptions thrown here.
```

---

## 5. Implement the service

```
Implement src/contacts/contacts.service.ts.

Rules from CLAUDE.md: no TypeORM imports, throw NestJS exceptions only,
never bypass the repository.

Methods:
1. create(dto) — check findActiveByEmail first → ConflictException if found.
   Default status to Active if not supplied. Call repo.save().

2. findAll(query) — delegate to repo.findAllPaginated(query).

3. findOne(id) — call repo.findById(id) → NotFoundException if null.

4. update(id, dto) — call findOne first (throws 404).
   If dto.email differs from current email, check findActiveByEmail
   and throw ConflictException if another contact owns it.
   Object.assign(contact, dto), call repo.save().

5. remove(id) — call findOne first (throws 404). Then repo.softDelete(id).
   Return { message: `Contact #${id} deleted` }.
```

---

## 6. Implement the controller

```
Implement src/contacts/contacts.controller.ts.

@Controller('api/v1/contacts')
@UseGuards(ApiKeyGuard)
@ApiTags('contacts')
@ApiSecurity('x-api-key')

5 routes:
POST   /          → create(@Body() dto: CreateContactDto)  @HttpCode(201)
GET    /          → findAll(@Query() query: QueryContactDto)
GET    /:id       → findOne(@Param('id', ParseIntPipe) id: number)
PATCH  /:id       → update(@Param('id', ParseIntPipe) id, @Body() dto: UpdateContactDto)
DELETE /:id       → remove(@Param('id', ParseIntPipe) id: number)

No logic. Return service result directly. Let ResponseInterceptor wrap it.
```

---

## 7. Wire globals in main.ts

```
Implement src/main.ts:

1. morgan('combined') as middleware
2. useGlobalPipes: ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true })
3. useGlobalInterceptors: new ResponseInterceptor()
4. useGlobalFilters: new HttpExceptionFilter()
5. Swagger: DocumentBuilder with title 'Contact Management API', version '1.0',
   addApiKey({ type: 'apiKey', in: 'header', name: 'x-api-key' }, 'x-api-key')
   mount at /api/docs
6. listen on process.env.PORT ?? 3000
```

---

## 8. Write unit tests for the service

```
Write test/unit/contacts.service.spec.ts.

Mock ContactsRepository with jest.fn() for all methods.
Test cases required:
1. create — success path returns saved contact
2. create — throws ConflictException when findActiveByEmail returns a contact
3. findOne — throws NotFoundException when findById returns null
4. update — throws ConflictException when new email belongs to a different active contact
5. remove — throws NotFoundException if contact does not exist
6. remove — calls softDelete with the correct id

Use NestJS Testing module. No real DB connection.
```

---

## 9. Docker setup

```
Create Dockerfile (multi-stage: builder + runtime on node:20-alpine)
and docker-compose.yml with:
- api service: builds from Dockerfile, ports 3000:3000, env_file .env,
  depends_on db with healthcheck condition
- db service: postgres:16-alpine, env vars from .env, port 5432:5432,
  healthcheck: pg_isready, named volume pgdata

Also create .env.example with all variables from CLAUDE.md environment section.
```

---

## 10. Full sanity check

```
Review the entire codebase against these rules from CLAUDE.md:
1. No business logic in the controller
2. No TypeORM imports in the service
3. All responses go through ResponseInterceptor (no manual res.json())
4. Only NestJS exceptions are thrown (NotFoundException, ConflictException, etc.)
5. Soft delete only — no .delete() or .remove() calls
6. Emails are lowercased in the DTO transform
7. sortBy is whitelisted in the repository

List every violation found. For each violation, show the file, line,
and the one-line fix required.
```
