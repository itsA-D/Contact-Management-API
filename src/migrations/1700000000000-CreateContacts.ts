import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateContacts1700000000000 implements MigrationInterface {
  name = 'CreateContacts1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "contacts_status_enum" AS ENUM ('Active', 'Inactive')`,
    );

    await queryRunner.query(`
      CREATE TABLE "contacts" (
        "id" SERIAL NOT NULL,
        "first_name" character varying NOT NULL,
        "last_name" character varying,
        "email" character varying NOT NULL,
        "phone_number" character varying,
        "company_name" character varying,
        "status" "contacts_status_enum" NOT NULL DEFAULT 'Active',
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_contacts_id" PRIMARY KEY ("id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_contacts_email" ON "contacts" ("email")`,
    );

    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_contacts_email_active"
      ON "contacts" ("email")
      WHERE "deleted_at" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "contacts"`);
    await queryRunner.query(`DROP TYPE "contacts_status_enum"`);
  }
}
