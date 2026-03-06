import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Unique,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Team } from './team.model';
import { User } from './user.model';

export enum TeamMemberRole {
  MENTOR   = 'MENTOR',
  EMPLOYEE = 'EMPLOYEE',
  INTERN   = 'INTERN',
}

@Entity('team_members')
@Unique(['team_id', 'user_id'])
export class TeamMember {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → teams
  @Column({ type: 'int' })
  team_id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'enum', enum: TeamMemberRole })
  role: TeamMemberRole;

  @CreateDateColumn({ type: 'timestamp', name: 'joined_at' })
  joined_at: Date;

  // NULL = đang trong team, có giá trị = đã rời
  @Column({ type: 'timestamp', nullable: true })
  left_at: Date | null;

  @ManyToOne(() => Team)
  @JoinColumn({ name: 'team_id' })
  team: Team;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}
