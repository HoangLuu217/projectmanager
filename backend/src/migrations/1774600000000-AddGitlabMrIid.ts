import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGitlabMrIid1774600000000 implements MigrationInterface {
  name = 'AddGitlabMrIid1774600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gitlab_merge_requests" ADD COLUMN IF NOT EXISTS "gitlab_mr_iid" integer`
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gitlab_merge_requests" DROP COLUMN IF EXISTS "gitlab_mr_iid"`
    );
  }
}