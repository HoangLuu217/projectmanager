import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { User } from '../models/user.model';
import { Project } from '../models/project.model';
import { Task } from '../models/task.model';
import { ProjectMember } from '../models/project-member.model';

dotenv.config();

export const AppDataSource = new DataSource({
  type: 'postgres',

  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USERNAME || 'postgres',
  password: process.env.DB_PASSWORD || '1234',
  database: process.env.DB_NAME     || 'ProjectManagementDB1',

  synchronize: false,
  logging: process.env.NODE_ENV === 'development',

  entities:   ['src/models/*.model.ts'],
  migrations: ['src/migrations/*.ts'],
});

