import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class UpdateMeetingsRecordingLink1776200000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    // Drop is_recording_enabled column
    if (await queryRunner.hasColumn('meetings', 'is_recording_enabled')) {
      await queryRunner.dropColumn('meetings', 'is_recording_enabled');
    }

    // Add recording_link column
    if (!await queryRunner.hasColumn('meetings', 'recording_link')) {
      await queryRunner.addColumn(
        'meetings',
        new TableColumn({
          name: 'recording_link',
          type: 'varchar',
          length: '500',
          isNullable: true,
        })
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop recording_link column
    if (await queryRunner.hasColumn('meetings', 'recording_link')) {
      await queryRunner.dropColumn('meetings', 'recording_link');
    }

    // Re-add is_recording_enabled column
    if (!await queryRunner.hasColumn('meetings', 'is_recording_enabled')) {
      await queryRunner.addColumn(
        'meetings',
        new TableColumn({
          name: 'is_recording_enabled',
          type: 'boolean',
          default: false,
          isNullable: false,
        })
      );
    }
  }
}
