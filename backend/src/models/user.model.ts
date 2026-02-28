import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
} from 'typeorm';

export enum UserRole {
  ADMIN         = 'ADMIN',
  PROJECT_OWNER = 'PROJECT_OWNER',
  MEMBER        = 'MEMBER',
}

export enum AuthProvider {
  LOCAL  = 'LOCAL',
  GOOGLE = 'GOOGLE',
  GITLAB = 'GITLAB',
}

@Entity('users')
@Check(`"provider" != 'LOCAL' OR "password_hash" IS NOT NULL`)
@Check(`"provider" = 'LOCAL' OR "provider_id" IS NOT NULL`)
export class User {

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  // NULL nếu đăng nhập OAuth
  @Column({ type: 'varchar', length: 255, nullable: true })
  password_hash: string | null;

  @Column({ type: 'varchar', length: 255 })
  full_name: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  avatar_url: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'enum', enum: UserRole })
  role: UserRole;

  @Column({ type: 'enum', enum: AuthProvider, default: AuthProvider.LOCAL })
  provider: AuthProvider;

  // NULL nếu đăng nhập LOCAL
  @Column({ type: 'varchar', length: 255, nullable: true })
  provider_id: string | null;

  // Email bên Google/GitLab — dùng để match commit
  @Column({ type: 'varchar', length: 255, nullable: true })
  provider_email: string | null;

  // Gộp từ bảng refresh_tokens — chỉ 1 thiết bị đăng nhập tại 1 thời điểm
  @Column({ type: 'varchar', length: 500, nullable: true })
  refresh_token: string | null;

  @Column({ type: 'timestamp', nullable: true })
  token_expires_at: Date | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
