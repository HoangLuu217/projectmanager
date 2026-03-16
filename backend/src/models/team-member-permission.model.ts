import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Unique,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { TeamMember } from './team-member.model';

export enum TeamPermission {
  VIEW_TASK     = 'VIEW_TASK',
  CREATE_TASK   = 'CREATE_TASK',
  UPDATE_TASK   = 'UPDATE_TASK',
  DELETE_TASK   = 'DELETE_TASK',
  REVIEW_MR     = 'REVIEW_MR',
  MERGE_MR      = 'MERGE_MR',
  MANAGE_INTERN = 'MANAGE_INTERN',
}

@Entity('team_member_permissions')
@Unique(['team_member_id', 'permission'])
export class TeamMemberPermission {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → team_members
  @Column({ type: 'int' })
  team_member_id: number;

  @Column({ type: 'enum', enum: TeamPermission })
  permission: TeamPermission;

  @ManyToOne(() => TeamMember)
  @JoinColumn({ name: 'team_member_id' })
  teamMember: TeamMember;
}
