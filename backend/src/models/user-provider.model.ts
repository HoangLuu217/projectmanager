import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { User } from './user.model';

export enum AuthProvider {
  GOOGLE = 'google',
  GITLAB = 'gitlab',
  LOCAL = 'local'
}

@Entity('user_providers')
@Index(['user_id', 'provider'], { unique: true })  // Một user chỉ có 1 provider của mỗi loại
export class UserProvider {
  @PrimaryGeneratedColumn('increment')
  id!: number;

  @Column({ name: 'user_id' })
  user_id!: number;

  @ManyToOne(() => User, (user) => user.providers, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user!: User;

  @Column({ type: 'enum', enum: AuthProvider })
  provider!: AuthProvider;

  @Column({ type: 'varchar', nullable: true })
  provider_id?: string;

  @Column({ type: 'varchar', nullable: true })
  provider_email?: string;

  @Column({ type: 'varchar', nullable: true })
  access_token?: string;

  @Column({ type: 'timestamptz', nullable: true })
  access_token_expires_at?: Date;

  @Column({ type: 'varchar', nullable: true })
  refresh_token!: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  token_expires_at!: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at!: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at!: Date;
}
