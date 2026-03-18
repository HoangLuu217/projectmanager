import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DB_URL || process.env.DATABASE_URL;
const useUrl = !!databaseUrl;
const isDev = process.env.NODE_ENV === 'development';

const isCompiled = __dirname.endsWith('dist') || __dirname.includes('dist');
const modelsPattern = isCompiled ? 'dist/models/*.model.js' : 'src/models/*.model.ts';
const migrationsPattern = isCompiled ? 'dist/migrations/*.js' : 'src/migrations/*.ts';

const dbConfig: any = {
  type: 'postgres',
  synchronize: true,
  logging: isDev,
  entities: [modelsPattern],
  migrations: [migrationsPattern],
};

if (useUrl) {
  dbConfig.url = databaseUrl;
  dbConfig.ssl = { rejectUnauthorized: false };
} else {
  dbConfig.host = process.env.DB_HOST || 'localhost';
  dbConfig.port = parseInt(process.env.DB_PORT || '5432', 10);
  dbConfig.username = process.env.DB_USERNAME || 'postgres';
  dbConfig.password = process.env.DB_PASSWORD || '1234';
  dbConfig.database = process.env.DB_NAME || 'ProjectManagementDB';
}

export const AppDataSource = new DataSource(dbConfig);
