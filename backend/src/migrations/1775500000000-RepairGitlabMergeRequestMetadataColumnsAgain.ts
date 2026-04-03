import { MigrationInterface, QueryRunner } from 'typeorm';

export class RepairGitlabMergeRequestMetadataColumnsAgain1775500000000 implements MigrationInterface {
  name = 'RepairGitlabMergeRequestMetadataColumnsAgain1775500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'gitlab_merge_requests_pipeline_status_enum'
        ) THEN
          CREATE TYPE "gitlab_merge_requests_pipeline_status_enum" AS ENUM ('SUCCESS', 'FAILED', 'RUNNING');
        END IF;
      END
      $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "gitlab_merge_requests"
      ADD COLUMN IF NOT EXISTS "author_name" character varying(255),
      ADD COLUMN IF NOT EXISTS "author_username" character varying(255),
      ADD COLUMN IF NOT EXISTS "author_avatar_url" character varying(1000),
      ADD COLUMN IF NOT EXISTS "comment_count" integer NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "pipeline_status" "gitlab_merge_requests_pipeline_status_enum";
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "gitlab_merge_requests"
      DROP COLUMN IF EXISTS "pipeline_status",
      DROP COLUMN IF EXISTS "comment_count",
      DROP COLUMN IF EXISTS "author_avatar_url",
      DROP COLUMN IF EXISTS "author_username",
      DROP COLUMN IF EXISTS "author_name";
    `);

    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM pg_type
          WHERE typname = 'gitlab_merge_requests_pipeline_status_enum'
        ) THEN
          DROP TYPE "gitlab_merge_requests_pipeline_status_enum";
        END IF;
      END
      $$;
    `);
  }
}