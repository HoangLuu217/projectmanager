import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGitlabWebhookColumns1773400000000 implements MigrationInterface {
  name = 'AddGitlabWebhookColumns1773400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gitlab_configs" ADD COLUMN IF NOT EXISTS "gitlab_webhook_id" integer`,
    );
    await queryRunner.query(
      `ALTER TABLE "gitlab_configs" ADD COLUMN IF NOT EXISTS "gitlab_webhook_url" character varying(1000)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "gitlab_configs" DROP COLUMN IF EXISTS "gitlab_webhook_url"`,
    );
    await queryRunner.query(
      `ALTER TABLE "gitlab_configs" DROP COLUMN IF EXISTS "gitlab_webhook_id"`,
    );
  }
}
