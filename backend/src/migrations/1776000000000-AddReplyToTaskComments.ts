import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddReplyToTaskComments1776000000000 implements MigrationInterface {
  name = 'AddReplyToTaskComments1776000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task_comments" ADD COLUMN IF NOT EXISTS "reply_to" integer`,
    );
    
    // Add foreign key constraint for reply_to column
    await queryRunner.query(
      `ALTER TABLE "task_comments" ADD CONSTRAINT "FK_task_comments_reply_to" FOREIGN KEY ("reply_to") REFERENCES "task_comments"("id") ON DELETE SET NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "task_comments" DROP CONSTRAINT IF EXISTS "FK_task_comments_reply_to"`,
    );
    await queryRunner.query(
      `ALTER TABLE "task_comments" DROP COLUMN IF EXISTS "reply_to"`,
    );
  }
}
