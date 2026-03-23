import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMissingPermissions1739000000000 implements MigrationInterface {
    name = 'AddMissingPermissions1739000000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Add missing permission values to enum
        await queryRunner.query(`
            ALTER TYPE "public"."project_member_permissions_permission_enum" 
            ADD VALUE 'VIEW_MEMBERS' AFTER 'VIEW_PROJECT'
        `);
        
        await queryRunner.query(`
            ALTER TYPE "public"."project_member_permissions_permission_enum" 
            ADD VALUE 'MANAGE_PERMISSIONS' AFTER 'MANAGE_MEMBER'
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Note: PostgreSQL doesn't support removing enum values directly
        // This is a one-way migration
    }
}
