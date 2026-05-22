import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { join } from 'path';
import { Contact } from './contacts/entities/contact.entity';

config();

export default new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  entities: [Contact],
  migrations: [join(__dirname, 'migrations', '*.{ts,js}')],
  synchronize: false,
});
