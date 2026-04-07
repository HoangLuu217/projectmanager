import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGitlabIssueAssignedNotificationType1776100000000 implements MigrationInterface {
  name = 'AddGitlabIssueAssignedNotificationType1776100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_enum e
          JOIN pg_type t ON t.oid = e.enumtypid
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = 'public'
            AND t.typname = 'notifications_type_enum'
            AND e.enumlabel = 'GITLAB_ISSUE_ASSIGNED'
        ) THEN
          ALTER TYPE "public"."notifications_type_enum" ADD VALUE 'GITLAB_ISSUE_ASSIGNED';
        END IF;
      END $$;
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_enum e
          JOIN pg_type t ON t.oid = e.enumtypid
          JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = 'public'
            AND t.typname = 'notifications_ref_table_enum'
            AND e.enumlabel = 'GITLAB_ISSUES'
        ) THEN
          ALTER TYPE "public"."notifications_ref_table_enum" ADD VALUE 'GITLAB_ISSUES';
        END IF;
      END $$;
    `);
  }

  public async down(): Promise<void> {
    // PostgreSQL cannot remove enum values safely; leave values in place.
  }
}
