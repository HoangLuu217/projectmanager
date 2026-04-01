import { MigrationInterface, QueryRunner } from 'typeorm';

export class ChangeGitlabPipelineIdToVarchar1773900000000 implements MigrationInterface {
  name = 'ChangeGitlabPipelineIdToVarchar1773900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = await queryRunner.hasColumn('gitlab_pipelines', 'gitlab_pipeline_id');
    if (!hasColumn) return;

    await queryRunner.query(
      `ALTER TABLE "gitlab_pipelines" ALTER COLUMN "gitlab_pipeline_id" TYPE varchar(32) USING "gitlab_pipeline_id"::varchar`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasColumn = await queryRunner.hasColumn('gitlab_pipelines', 'gitlab_pipeline_id');
    if (!hasColumn) return;

    await queryRunner.query(
      `ALTER TABLE "gitlab_pipelines" ALTER COLUMN "gitlab_pipeline_id" TYPE int USING NULLIF(regexp_replace("gitlab_pipeline_id", '[^0-9]', '', 'g'), '')::int`,
    );
  }
}
