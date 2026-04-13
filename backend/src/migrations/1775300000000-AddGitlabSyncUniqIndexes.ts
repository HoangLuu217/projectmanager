import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGitlabSyncUniqIndexes1775300000000 implements MigrationInterface {
  name = 'AddGitlabSyncUniqIndexes1775300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "ux_gitlab_pipelines_config_gitlab_id" ON "gitlab_pipelines" ("gitlab_config_id", "gitlab_pipeline_id") WHERE "gitlab_pipeline_id" IS NOT NULL`
    );

    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "ux_gitlab_mrs_config_iid" ON "gitlab_merge_requests" ("gitlab_config_id", "gitlab_mr_iid") WHERE "gitlab_mr_iid" IS NOT NULL`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "ux_gitlab_mrs_config_iid"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "ux_gitlab_pipelines_config_gitlab_id"`);
  }
}
