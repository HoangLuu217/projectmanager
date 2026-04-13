import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProjectActivity1738713600000 implements MigrationInterface {
  name = 'CreateProjectActivity1738713600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (!(await queryRunner.hasTable('project_activity'))) {
      await queryRunner.query(`
        CREATE TABLE "project_activity" (
          "id" SERIAL NOT NULL,
          "project_id" integer NOT NULL,
          "user_id" integer NOT NULL,
          "type" character varying(100) NOT NULL,
          "entity_type" character varying(100) NOT NULL,
          "entity_id" character varying(100) NOT NULL,
          "description" text,
          "created_at" TIMESTAMP NOT NULL DEFAULT now(),
          CONSTRAINT "PK_project_activity" PRIMARY KEY ("id")
        )
      `);
      await queryRunner.query(
        `ALTER TABLE "project_activity" ADD CONSTRAINT "FK_project_activity_project" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
      );
      await queryRunner.query(
        `ALTER TABLE "project_activity" ADD CONSTRAINT "FK_project_activity_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "project_activity" DROP CONSTRAINT "FK_project_activity_user"`
    );
    await queryRunner.query(
      `ALTER TABLE "project_activity" DROP CONSTRAINT "FK_project_activity_project"`
    );
    await queryRunner.query(`DROP TABLE "project_activity"`);
  }
}
