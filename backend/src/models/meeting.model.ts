import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { Project } from './project.model';
import { Sprint } from './sprint.model';
import { User } from './user.model';
import { MeetingParticipant } from './meeting-participant.model';

export enum MeetingStatus {
  SCHEDULED = 'SCHEDULED',
  ONGOING = 'ONGOING',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export enum MeetingType {
  SPRINT_SYNC = 'SPRINT_SYNC',
  STANDUP = 'STANDUP',
  RETROSPECTIVE = 'RETROSPECTIVE',
  PLANNING = 'PLANNING',
  CUSTOM = 'CUSTOM',
}

@Entity('meetings')
export class Meeting {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  project_id: number;

  @Column({ type: 'int', nullable: true })
  sprint_id: number | null;

  @Column({ type: 'int' })
  created_by: number;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({
    type: 'enum',
    enum: MeetingType,
    default: MeetingType.CUSTOM,
  })
  meeting_type: MeetingType;

  @Column({
    type: 'enum',
    enum: MeetingStatus,
    default: MeetingStatus.SCHEDULED,
  })
  status: MeetingStatus;

  @Column({ type: 'timestamptz' })
  start_time: Date;

  @Column({ type: 'timestamptz', nullable: true })
  end_time: Date | null;

  @Column({ type: 'int', nullable: true })
  duration_minutes: number | null;

  @Column({ type: 'varchar', length: 500 })
  jitsi_room_url: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  jitsi_room_name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  recording_link: string | null;

  @Column({ type: 'int', nullable: true })
  max_participants: number | null;

  @Column({ type: 'int', default: 0 })
  participant_count: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  passcode: string | null;

  @Column({ type: 'boolean', default: false })
  send_notifications: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  // Relations
  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @ManyToOne(() => Sprint, { nullable: true })
  @JoinColumn({ name: 'sprint_id' })
  sprint: Sprint;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  creator: User;

  @OneToMany(() => MeetingParticipant, (participant) => participant.meeting, {
    eager: false,
  })
  participants: MeetingParticipant[];
}
