import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Unique,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { ProjectMember } from './project-member.model';

export enum ProjectPermission {
  VIEW_PROJECT        = 'VIEW_PROJECT',
  VIEW_MEMBERS        = 'VIEW_MEMBERS',
  VIEW_TASK           = 'VIEW_TASK',
  CREATE_TASK         = 'CREATE_TASK',
  UPDATE_TASK         = 'UPDATE_TASK',
  DELETE_TASK         = 'DELETE_TASK',
  REVIEW_MR           = 'REVIEW_MR',
  MERGE_MR            = 'MERGE_MR',
  CREATE_SPRINT       = 'CREATE_SPRINT',
  UPDATE_SPRINT       = 'UPDATE_SPRINT',
  DELETE_SPRINT       = 'DELETE_SPRINT',
  VIEW_QUALITY_SCORE  = 'VIEW_QUALITY_SCORE',
  VIEW_SECURITY       = 'VIEW_SECURITY',
  MANAGE_MEMBER       = 'MANAGE_MEMBER',
  MANAGE_PERMISSIONS  = 'MANAGE_PERMISSIONS',
  DELETE_PROJECT      = 'DELETE_PROJECT',
}

@Entity('project_member_permissions')
@Unique(['project_member_id', 'permission'])
export class ProjectMemberPermission {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → project_members
  @Column({ type: 'int' })
  project_member_id: number;

  @Column({ type: 'enum', enum: ProjectPermission })
  permission: ProjectPermission;

  @ManyToOne(() => ProjectMember)
  @JoinColumn({ name: 'project_member_id' })
  projectMember: ProjectMember;
}

