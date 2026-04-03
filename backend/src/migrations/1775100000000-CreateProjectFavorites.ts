import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateProjectFavorites1775100000000 implements MigrationInterface {
  name = 'CreateProjectFavorites1775100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasTable = await queryRunner.hasTable('project_favorites');
    if (hasTable) {
      return;
    }

    await queryRunner.query(`
      CREATE TABLE "project_favorites" (
        "id" SERIAL NOT NULL,
        "user_id" integer NOT NULL,
        "project_id" integer NOT NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_project_favorites_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_project_favorites_user_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_project_favorites_project_id" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE,
        CONSTRAINT "UQ_project_favorites_user_project" UNIQUE ("user_id", "project_id")
      )
    `);

    await queryRunner.query(
      `CREATE INDEX "IDX_project_favorites_user_id" ON "project_favorites" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_project_favorites_project_id" ON "project_favorites" ("project_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_favorites_project_id"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_project_favorites_user_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "project_favorites"`);
  }
}
