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

  @Column({ type: 'enum', enum: UserRole, default: UserRole.MEMBER })
  role!: UserRole;

  @Column({ type: 'int', nullable: true })
  gitlab_user_id!: number | null;

  @Column({ default: true })
  is_active!: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;

  // Relations
  @OneToMany(() => UserProvider, (provider) => provider.user, { cascade: true })
  providers!: UserProvider[];

  @OneToMany(() => ProjectMember, (projectMember) => projectMember.user)
  projectMemberships!: ProjectMember[];

  @OneToMany(() => Task, (task) => task.assignee)
  assignedTasks!: Task[];
}
