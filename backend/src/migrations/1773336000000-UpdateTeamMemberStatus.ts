import { MigrationInterface, QueryRunner } from "typeorm";

export class UpdateTeamMemberStatus1773336000000 implements MigrationInterface {
    name = 'UpdateTeamMemberStatus1773336000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const hasStatusColumn = await queryRunner.hasColumn('team_members', 'status');
        if (hasStatusColumn) {
            return;
        }
        // 1. Drop UNIQUE constraint on (team_id, user_id)
        await queryRunner.query(`ALTER TABLE "team_members" DROP CONSTRAINT IF EXISTS "UQ_1d3c06a8217a8785e2af0ec4ab8"`);

        // 2. Create status enum type
        await queryRunner.query(`CREATE TYPE "public"."team_members_status_enum" AS ENUM('Pending', 'Active', 'Inactive', 'Removed')`);

        // 3. Add status column with enum type
        await queryRunner.query(`ALTER TABLE "team_members" ADD COLUMN "status" "public"."team_members_status_enum" NOT NULL DEFAULT 'Active'`);

        // 4. Migrate existing data: 
        // If left_at IS NULL → status = 'Active'
        // If left_at IS NOT NULL → status = 'Removed'
        await queryRunner.query(`
            UPDATE "team_members" 
            SET status = CASE 
                WHEN left_at IS NULL THEN 'Active'
                ELSE 'Removed'
            END
        `);

        // 5. Drop left_at column (no longer needed)
        await queryRunner.query(`ALTER TABLE "team_members" DROP COLUMN "left_at"`);

        // 6. Drop old role enum type (no longer used)
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."team_members_role_enum"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // 1. Recreate role enum (for rollback)
        await queryRunner.query(`CREATE TYPE "public"."team_members_role_enum" AS ENUM('MENTOR', 'EMPLOYEE', 'INTERN')`);

        // 2. Add back left_at column
        await queryRunner.query(`ALTER TABLE "team_members" ADD COLUMN "left_at" TIMESTAMP NULL`);

        // 3. Migrate data back:
        // If status = 'Removed' → left_at = NOW()
        // Otherwise → left_at = NULL
        await queryRunner.query(`
            UPDATE "team_members" 
            SET left_at = CASE 
                WHEN status = 'Removed' THEN NOW()
                ELSE NULL
            END
        `);

        // 4. Drop status column
        await queryRunner.query(`ALTER TABLE "team_members" DROP COLUMN "status"`);

        // 5. Drop status enum type
        await queryRunner.query(`DROP TYPE "public"."team_members_status_enum"`);

        // 6. Re-add UNIQUE constraint on (team_id, user_id)
        await queryRunner.query(`ALTER TABLE "team_members" ADD CONSTRAINT "UQ_1d3c06a8217a8785e2af0ec4ab8" UNIQUE ("team_id", "user_id")`);
    }

}
