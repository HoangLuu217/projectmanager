import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMissingPermissions1739000000000 implements MigrationInterface {
    name = 'AddMissingPermissions1739000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Make enum updates idempotent for environments where labels already exist.
        await queryRunner.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON t.oid = e.enumtypid
                    JOIN pg_namespace n ON n.oid = t.typnamespace
                    WHERE n.nspname = 'public'
                        AND t.typname = 'project_member_permissions_permission_enum'
                        AND e.enumlabel = 'VIEW_MEMBERS'
                ) THEN
                    ALTER TYPE "public"."project_member_permissions_permission_enum"
                    ADD VALUE 'VIEW_MEMBERS' AFTER 'VIEW_PROJECT';
                END IF;
            END $$;
        `);

        await queryRunner.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON t.oid = e.enumtypid
                    JOIN pg_namespace n ON n.oid = t.typnamespace
                    WHERE n.nspname = 'public'
                        AND t.typname = 'project_member_permissions_permission_enum'
                        AND e.enumlabel = 'MANAGE_PERMISSIONS'
                ) THEN
                    ALTER TYPE "public"."project_member_permissions_permission_enum"
                    ADD VALUE 'MANAGE_PERMISSIONS' AFTER 'MANAGE_MEMBER';
                END IF;
            END $$;
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Note: PostgreSQL doesn't support removing enum values directly
        // This is a one-way migration
    }
}
