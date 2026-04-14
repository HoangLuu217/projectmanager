import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';

dotenv.config();

let isCompiled = false;
try {
  // __dirname will be available in ts-node-dev (CommonJS) 
  // It throws a ReferenceError when imported as ESM by TypeORM CLI loader
  isCompiled = __dirname.endsWith('dist') || __dirname.includes('dist');
} catch (e) {
  isCompiled = false; // If it fails, assume we are in dev/TS environment
}

const databaseUrl = process.env.DB_URL || process.env.DATABASE_URL;
const useUrl = !!databaseUrl;
const isDev = process.env.NODE_ENV === 'development';

const modelsPattern = isCompiled ? 'dist/models/*.model.js' : 'src/models/*.model.ts';
const migrationsPattern = isCompiled ? 'dist/migrations/*.js' : 'src/migrations/*.ts';

const dbConfig: any = {
  type: 'postgres',
  synchronize: false, 
  logging: false, // Disable SQL logging to see app logs
  entities: [modelsPattern],
  migrations: [migrationsPattern],
  extra: {
    options: '-c timezone=Asia/Ho_Chi_Minh',
  },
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
