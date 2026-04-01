import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnforceSingleActiveTeamPerUser1774500000000 implements MigrationInterface {
  name = 'EnforceSingleActiveTeamPerUser1774500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_team_members_active_user"`);

    await queryRunner.query(`
      WITH ranked_active AS (
        SELECT
          id,
          user_id,
          ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY joined_at DESC, id DESC) AS rn
        FROM team_members
        WHERE status = 'Active'
      )
      UPDATE team_members tm
        SET status = 'Removed'
      FROM ranked_active ra
      WHERE tm.id = ra.id
        AND ra.rn > 1
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_team_members_active_user"
      ON "team_members" ("user_id")
      WHERE status = 'Active'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_team_members_active_user"`);
  }
}
