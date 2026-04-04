import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddInvitationReceivedNotificationType1775600000000 implements MigrationInterface {
  name = 'AddInvitationReceivedNotificationType1775600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_enum e
                    JOIN pg_type t ON t.oid = e.enumtypid
                    JOIN pg_namespace n ON n.oid = t.typnamespace
                    WHERE n.nspname = 'public'
                        AND t.typname = 'notifications_type_enum'
                        AND e.enumlabel = 'INVITATION_RECEIVED'
                ) THEN
                    ALTER TYPE "public"."notifications_type_enum" ADD VALUE 'INVITATION_RECEIVED';
                END IF;
            END $$;
        `);
  }

  public async down(): Promise<void> {
    // PostgreSQL cannot remove enum values safely; leave value in place.
  }
}
