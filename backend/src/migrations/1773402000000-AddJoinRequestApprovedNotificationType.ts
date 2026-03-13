import { MigrationInterface, QueryRunner } from "typeorm";

export class AddJoinRequestApprovedNotificationType1773402000000 implements MigrationInterface {
    name = 'AddJoinRequestApprovedNotificationType1773402000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(
            `ALTER TYPE "public"."notifications_type_enum" ADD VALUE IF NOT EXISTS 'JOIN_REQUEST_APPROVED'`
        );
    }

    public async down(_: QueryRunner): Promise<void> {
        // PostgreSQL does not support dropping enum values directly.
    }
}