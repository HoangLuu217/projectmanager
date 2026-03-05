import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { ProjectMember } from './project-member.model';
import { Task } from './task.model';

export enum UserRole {
  ADMIN = 'admin',
  MANAGER = 'manager',
  MEMBER = 'member'
}

export enum AuthProvider {
  GOOGLE = 'google',
  GITLAB = 'gitlab',
  LOCAL = 'local'
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ unique: true })
  email!: string;

  @Column({ type: 'varchar', nullable: true })
  password_hash!: string | null;

  @Column()
  full_name!: string;

  @Column({ type: 'varchar', nullable: true })
  avatar_url!: string | null;

  @Column({ type: 'enum', enum: AuthProvider, default: AuthProvider.GOOGLE })
  provider!: AuthProvider;

  @Column({ type: 'varchar', nullable: true })
  provider_id!: string | null;

  @Column({ type: 'varchar', nullable: true })
  provider_email!: string | null;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.MEMBER })
  role!: UserRole;

  @Column({ default: true })
  is_active!: boolean;

  @Column({ type: 'varchar', nullable: true })
  refresh_token!: string | null;

  @Column({ type: 'timestamp', nullable: true })
  token_expires_at!: Date | null;

  @CreateDateColumn()
  created_at!: Date;

  @UpdateDateColumn()
  updated_at!: Date;

  @OneToMany(() => ProjectMember, (projectMember) => projectMember.user)
  projectMemberships!: ProjectMember[];

  @OneToMany(() => Task, (task) => task.assignee)
  assignedTasks!: Task[];

  @Column({ type: 'varchar', nullable: true })
  gitlab_access_token?: string;

  @Column({ type: 'timestamp', nullable: true })
  gitlab_token_expires_at?: Date;
}
