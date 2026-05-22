import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataType, newDb } from 'pg-mem';
import request, { Response } from 'supertest';
import { DataSource } from 'typeorm';
import { AllExceptionsFilter } from '../../src/common/filters/all-exceptions.filter';
import { HttpExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';
import { ContactsModule } from '../../src/contacts/contacts.module';
import { Contact } from '../../src/contacts/entities/contact.entity';

const API_KEY = 'test-api-key';
const BASE = '/api/v1/contacts';

describe('Contacts (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    jest.setTimeout(30000);
    process.env.API_KEY = API_KEY;

    const memoryDb = newDb();
    memoryDb.public.registerFunction({
      name: 'version',
      implementation: () => 'PostgreSQL 16.0',
    });
    memoryDb.public.registerFunction({
      name: 'current_database',
      returns: DataType.text,
      implementation: () => 'contacts_test',
    });
    memoryDb.public.registerFunction({
      name: 'current_schema',
      returns: DataType.text,
      implementation: () => 'public',
    });

    dataSource = await memoryDb.adapters.createTypeormDataSource({
      type: 'postgres',
      entities: [Contact],
      synchronize: true,
    });
    await dataSource.initialize();
    await dataSource.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_contacts_email_active
      ON contacts (email)
      WHERE deleted_at IS NULL
    `);

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        TypeOrmModule.forRootAsync({
          useFactory: () => dataSource.options,
          dataSourceFactory: async () => dataSource,
        }),
        ContactsModule,
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new AllExceptionsFilter(), new HttpExceptionFilter());
    await app.init();
  }, 30000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (dataSource?.isInitialized) {
      await dataSource.destroy();
    }
  });

  const auth = () => ({ 'x-api-key': API_KEY });

  const validContact = {
    firstName: 'Amit',
    lastName: 'Sharma',
    email: 'amit@example.com',
    phoneNumber: '+919876543210',
    companyName: 'Acme Corp',
    status: 'Active',
  };

  describe('authentication', () => {
    it('returns 401 without x-api-key header', () => {
      return request(app.getHttpServer())
        .get(BASE)
        .expect(401)
        .expect((res: Response) => {
          expect(res.body).toMatchObject({
            success: false,
            message: expect.any(String),
            errors: [],
          });
        });
    });
  });

  describe('POST /api/v1/contacts', () => {
    it('returns 201 with valid body', () => {
      return request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({ ...validContact, email: 'create-201@example.com' })
        .expect(201)
        .expect((res: Response) => {
          expect(res.body).toEqual({
            success: true,
            data: expect.objectContaining({
              id: expect.any(Number),
              firstName: 'Amit',
              lastName: 'Sharma',
              email: 'create-201@example.com',
              status: 'Active',
            }),
          });
        });
    });

    it('returns 400 with missing firstName', () => {
      return request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({
          email: 'missing-first@example.com',
          lastName: validContact.lastName,
        })
        .expect(400)
        .expect((res: Response) => {
          expect(res.body.success).toBe(false);
          expect(res.body.message).toBeDefined();
          expect(Array.isArray(res.body.errors)).toBe(true);
        });
    });

    it('returns 409 on duplicate email', async () => {
      const email = 'duplicate@example.com';
      await request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({ ...validContact, email })
        .expect(201);

      return request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({ ...validContact, email })
        .expect(409)
        .expect((res: Response) => {
          expect(res.body).toEqual({
            success: false,
            message: 'Email already exists',
            errors: [],
          });
        });
    });
  });

  describe('GET /api/v1/contacts', () => {
    it('returns 200 with pagination shape', async () => {
      await request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({ ...validContact, email: 'list@example.com' })
        .expect(201);

      return request(app.getHttpServer())
        .get(`${BASE}?page=1&limit=10`)
        .set(auth())
        .expect(200)
        .expect((res: Response) => {
          expect(res.body.success).toBe(true);
          expect(res.body.data).toMatchObject({
            data: expect.any(Array),
            total: expect.any(Number),
            page: 1,
            limit: 10,
            totalPages: expect.any(Number),
          });
        });
    });
  });

  describe('GET /api/v1/contacts/:id', () => {
    it('returns 404 for non-existent id', () => {
      return request(app.getHttpServer())
        .get(`${BASE}/999999`)
        .set(auth())
        .expect(404)
        .expect((res: Response) => {
          expect(res.body).toMatchObject({
            success: false,
            message: 'Contact #999999 not found',
            errors: [],
          });
        });
    });
  });

  describe('PATCH /api/v1/contacts/:id', () => {
    it('returns 200 with updated data', async () => {
      const createRes = await request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({ ...validContact, email: 'patch@example.com' })
        .expect(201);

      const id = createRes.body.data.id;

      return request(app.getHttpServer())
        .patch(`${BASE}/${id}`)
        .set(auth())
        .send({ firstName: 'Updated' })
        .expect(200)
        .expect((res: Response) => {
          expect(res.body).toEqual({
            success: true,
            data: expect.objectContaining({
              id,
              firstName: 'Updated',
              email: 'patch@example.com',
            }),
          });
        });
    });
  });

  describe('DELETE /api/v1/contacts/:id', () => {
    it('returns 200 and soft-deletes the contact', async () => {
      const createRes = await request(app.getHttpServer())
        .post(BASE)
        .set(auth())
        .send({ ...validContact, email: 'delete@example.com' })
        .expect(201);

      const id = createRes.body.data.id;

      await request(app.getHttpServer())
        .delete(`${BASE}/${id}`)
        .set(auth())
        .expect(200)
        .expect((res: Response) => {
          expect(res.body).toEqual({
            success: true,
            data: { message: `Contact #${id} deleted` },
          });
        });

      await request(app.getHttpServer())
        .get(`${BASE}/${id}`)
        .set(auth())
        .expect(404);
    });
  });
});
