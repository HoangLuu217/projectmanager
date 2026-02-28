import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
} from 'typeorm';

export enum ProjectMemberRole {
  MENTOR   = 'MENTOR',
  EMPLOYEE = 'EMPLOYEE',
  INTERN   = 'INTERN',
}

@Entity('project_members')
@Unique(['project_id', 'user_id'])
export class ProjectMember {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'enum', enum: ProjectMemberRole })
  role: ProjectMemberRole;

  @CreateDateColumn({ type: 'timestamp', name: 'joined_at' })
  joined_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
