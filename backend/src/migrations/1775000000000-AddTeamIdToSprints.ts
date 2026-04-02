import { MigrationInterface, QueryRunner } from "typeorm";

export class AddTeamIdToSprints1775000000000 implements MigrationInterface {
  name = 'AddTeamIdToSprints1775000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Check if column already exists
    const hasTeamIdColumn = await queryRunner.hasColumn('sprints', 'team_id');
    if (hasTeamIdColumn) {
      return;
    }

    // Add team_id column (nullable initially for existing sprints)
    await queryRunner.query(`ALTER TABLE "sprints" ADD COLUMN "team_id" integer`);

    // Add foreign key constraint
    await queryRunner.query(
      `ALTER TABLE "sprints" ADD CONSTRAINT "FK_sprints_team_id" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE`
    );

    // Create index on team_id for better query performance
    await queryRunner.query(
      `CREATE INDEX "IDX_sprints_team_id" ON "sprints" ("team_id")`
    );

    console.log("Migration AddTeamIdToSprints completed successfully");
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drop index
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sprints_team_id"`);

    // Drop foreign key
    await queryRunner.query(
      `ALTER TABLE "sprints" DROP CONSTRAINT IF EXISTS "FK_sprints_team_id"`
    );

    // Drop column
    await queryRunner.query(`ALTER TABLE "sprints" DROP COLUMN IF EXISTS "team_id"`);
  }
}
