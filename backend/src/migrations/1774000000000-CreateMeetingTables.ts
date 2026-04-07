import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateMeetingTables1774000000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Create meetings table
    await queryRunner.createTable(
      new Table({
        name: 'meetings',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'project_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'sprint_id',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'created_by',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'title',
            type: 'varchar',
            length: '255',
            isNullable: false,
          },
          {
            name: 'description',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'meeting_type',
            type: 'enum',
            enum: ['SPRINT_SYNC', 'STANDUP', 'RETROSPECTIVE', 'PLANNING', 'CUSTOM'],
            default: "'CUSTOM'",
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['SCHEDULED', 'ONGOING', 'COMPLETED', 'CANCELLED'],
            default: "'SCHEDULED'",
          },
          {
            name: 'start_time',
            type: 'timestamptz',
            isNullable: false,
          },
          {
            name: 'end_time',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'duration_minutes',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'jitsi_room_url',
            type: 'varchar',
            length: '500',
            isNullable: false,
          },
          {
            name: 'jitsi_room_name',
            type: 'varchar',
            length: '255',
            isNullable: false,
            isUnique: true,
          },
          {
            name: 'is_recording_enabled',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'max_participants',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'participant_count',
            type: 'int',
            default: 0,
            isNullable: false,
          },
          {
            name: 'passcode',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'send_notifications',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updated_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true
    );

    // Create meeting_participants table
    await queryRunner.createTable(
      new Table({
        name: 'meeting_participants',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'meeting_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'user_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'role',
            type: 'enum',
            enum: ['HOST', 'MODERATOR', 'PARTICIPANT'],
            default: "'PARTICIPANT'",
          },
          {
            name: 'joined_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'left_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'duration_seconds',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'had_camera',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'had_microphone',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updated_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true
    );

    // Create meeting_recordings table
    await queryRunner.createTable(
      new Table({
        name: 'meeting_recordings',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'meeting_id',
            type: 'int',
            isNullable: false,
          },
          {
            name: 'status',
            type: 'enum',
            enum: ['PENDING', 'RECORDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'ARCHIVED'],
            default: "'PENDING'",
          },
          {
            name: 'file_url',
            type: 'varchar',
            length: '1000',
            isNullable: true,
          },
          {
            name: 'storage_provider',
            type: 'enum',
            enum: ['AWS_S3', 'GOOGLE_CLOUD', 'AZURE_BLOB', 'LOCAL'],
            default: "'AWS_S3'",
          },
          {
            name: 'storage_key',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'file_size_bytes',
            type: 'bigint',
            isNullable: true,
          },
          {
            name: 'duration_seconds',
            type: 'int',
            isNullable: true,
          },
          {
            name: 'started_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'completed_at',
            type: 'timestamptz',
            isNullable: true,
          },
          {
            name: 'error_message',
            type: 'text',
            isNullable: true,
          },
          {
            name: 'video_quality',
            type: 'varchar',
            length: '255',
            isNullable: true,
          },
          {
            name: 'download_count',
            type: 'int',
            default: 0,
            isNullable: false,
          },
          {
            name: 'thumbnail_url',
            type: 'varchar',
            length: '500',
            isNullable: true,
          },
          {
            name: 'is_public',
            type: 'boolean',
            default: false,
            isNullable: false,
          },
          {
            name: 'created_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
          {
            name: 'updated_at',
            type: 'timestamptz',
            default: 'CURRENT_TIMESTAMP',
            isNullable: false,
          },
        ],
      }),
      true
    );

    // Add foreign keys
    await queryRunner.createForeignKey(
      'meetings',
      new TableForeignKey({
        columnNames: ['project_id'],
        referencedTableName: 'projects',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'meetings',
      new TableForeignKey({
        columnNames: ['sprint_id'],
        referencedTableName: 'sprints',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      })
    );

    await queryRunner.createForeignKey(
      'meetings',
      new TableForeignKey({
        columnNames: ['created_by'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'SET NULL',
      })
    );

    await queryRunner.createForeignKey(
      'meeting_participants',
      new TableForeignKey({
        columnNames: ['meeting_id'],
        referencedTableName: 'meetings',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'meeting_participants',
      new TableForeignKey({
        columnNames: ['user_id'],
        referencedTableName: 'users',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      })
    );

    await queryRunner.createForeignKey(
      'meeting_recordings',
      new TableForeignKey({
        columnNames: ['meeting_id'],
        referencedTableName: 'meetings',
        referencedColumnNames: ['id'],
        onDelete: 'CASCADE',
      })
    );

    // Create indexes for better query performance
    await queryRunner.createIndex(
      'meetings',
      new TableIndex({
        columnNames: ['project_id'],
        name: 'idx_meetings_project_id',
      })
    );

    await queryRunner.createIndex(
      'meetings',
      new TableIndex({
        columnNames: ['sprint_id'],
        name: 'idx_meetings_sprint_id',
      })
    );

    await queryRunner.createIndex(
      'meetings',
      new TableIndex({
        columnNames: ['created_by'],
        name: 'idx_meetings_created_by',
      })
    );

    await queryRunner.createIndex(
      'meetings',
      new TableIndex({
        columnNames: ['status'],
        name: 'idx_meetings_status',
      })
    );

    await queryRunner.createIndex(
      'meeting_participants',
      new TableIndex({
        columnNames: ['meeting_id'],
        name: 'idx_meeting_participants_meeting_id',
      })
    );

    await queryRunner.createIndex(
      'meeting_recordings',
      new TableIndex({
        columnNames: ['meeting_id'],
        name: 'idx_meeting_recordings_meeting_id',
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('meeting_recordings', true);
    await queryRunner.dropTable('meeting_participants', true);
    await queryRunner.dropTable('meetings', true);
  }
}
