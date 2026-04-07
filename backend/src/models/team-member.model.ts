import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Team } from './team.model';
import { User } from './user.model';

export enum TeamMemberStatus {
  PENDING = 'Pending',
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
  REMOVED = 'Removed',
}

@Entity('team_members')
export class TeamMember {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → teams
  @Column({ type: 'int' })
  team_id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  @Column({
    type: 'enum',
    enum: TeamMemberStatus,
    default: TeamMemberStatus.ACTIVE,
  })
  status: TeamMemberStatus;

  @CreateDateColumn({ type: 'timestamptz', name: 'joined_at' })
  joined_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  left_at: Date | null;

  @ManyToOne(() => Team)
  @JoinColumn({ name: 'team_id' })
  team: Team;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}
