import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, OneToMany } from 'typeorm';
import { ProjectMember } from './project-member.model';
import { Task } from './task.model';
import { UserProvider } from './user-provider.model';

export enum UserRole {
  ADMIN = 'admin',
  MEMBER = 'member'
}

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ unique: true })
  email!: string;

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

  // Relations
  @OneToMany(() => UserProvider, (provider) => provider.user, { cascade: true })
  providers!: UserProvider[];

  @OneToMany(() => ProjectMember, (projectMember) => projectMember.user)
  projectMemberships!: ProjectMember[];

  @OneToMany(() => Task, (task) => task.assignee)
  assignedTasks!: Task[];
}
