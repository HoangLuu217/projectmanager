import { MigrationInterface, QueryRunner } from "typeorm";

export class InitializeGitlabIssues1773400000000 implements MigrationInterface {
    name = 'InitializeGitlabIssues1773400000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if table already exists to avoid duplicate creation
        if (await queryRunner.hasTable('gitlab_issues')) {
            // Table exists, just ensure due_date column exists
            const table = await queryRunner.getTable("gitlab_issues");
            const hasColumn = table?.columns.some(col => col.name === "due_date");
            
            if (!hasColumn) {
                await queryRunner.query(`ALTER TABLE "gitlab_issues" ADD COLUMN "due_date" timestamp NULL`);
            }
            return;
        }

        // Create ENUM type for issue status (if not exists)
        try {
            await queryRunner.query(`CREATE TYPE "public"."gitlab_issues_status_enum" AS ENUM('OPENED', 'CLOSED', 'REOPENED')`);
        } catch (err: any) {
            if (!err?.message?.includes('already exists')) {
                throw err;
            }
        }
        
        // Create ENUM type for issue priority (if not exists)
        try {
            await queryRunner.query(`CREATE TYPE "public"."gitlab_issues_priority_enum" AS ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')`);
        } catch (err: any) {
            if (!err?.message?.includes('already exists')) {
                throw err;
            }
        }
        
        // Create gitlab_issues table with due_date included
        await queryRunner.query(`
            CREATE TABLE "gitlab_issues" (
                "id" SERIAL NOT NULL, 
                "gitlab_config_id" integer NOT NULL, 
                "gitlab_issue_id" integer NOT NULL, 
                "title" character varying(500) NOT NULL, 
                "description" text, 
                "status" "public"."gitlab_issues_status_enum" NOT NULL DEFAULT 'OPENED', 
                "priority" "public"."gitlab_issues_priority_enum" NOT NULL DEFAULT 'MEDIUM', 
                "assignee_id" integer, 
                "author_id" integer, 
                "task_id" integer, 
                "labels" text, 
                "gitlab_web_url" character varying(500), 
                "due_date" timestamp NULL,
                "created_at" TIMESTAMP NOT NULL DEFAULT now(), 
                "updated_at" TIMESTAMP NOT NULL DEFAULT now(), 
                "closed_at" TIMESTAMP, 
                CONSTRAINT "PK_gitlab_issues" PRIMARY KEY ("id")
            )
        `);

        // Create foreign key to gitlab_configs
        await queryRunner.query(`
            ALTER TABLE "gitlab_issues" 
            ADD CONSTRAINT "FK_gitlab_issues_config" 
            FOREIGN KEY ("gitlab_config_id") 
            REFERENCES "gitlab_configs"("id") 
            ON DELETE CASCADE 
            ON UPDATE NO ACTION
        `);

        // Create foreign key to users (author)
        await queryRunner.query(`
            ALTER TABLE "gitlab_issues" 
            ADD CONSTRAINT "FK_gitlab_issues_author" 
            FOREIGN KEY ("author_id") 
            REFERENCES "users"("id") 
            ON DELETE SET NULL 
            ON UPDATE NO ACTION
        `);

        // Create foreign key to users (assignee)
        await queryRunner.query(`
            ALTER TABLE "gitlab_issues" 
            ADD CONSTRAINT "FK_gitlab_issues_assignee" 
            FOREIGN KEY ("assignee_id") 
            REFERENCES "users"("id") 
            ON DELETE SET NULL 
            ON UPDATE NO ACTION
        `);

        // Create foreign key to tasks
        await queryRunner.query(`
            ALTER TABLE "gitlab_issues" 
            ADD CONSTRAINT "FK_gitlab_issues_task" 
            FOREIGN KEY ("task_id") 
            REFERENCES "tasks"("id") 
            ON DELETE SET NULL 
            ON UPDATE NO ACTION
        `);

        // Create index for faster queries
        await queryRunner.query(`CREATE INDEX "IDX_gitlab_issues_config" ON "gitlab_issues" ("gitlab_config_id")`);
        await queryRunner.query(`CREATE INDEX "IDX_gitlab_issues_status" ON "gitlab_issues" ("status")`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_gitlab_issues_unique" ON "gitlab_issues" ("gitlab_config_id", "gitlab_issue_id")`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Drop indexes
        await queryRunner.query(`DROP INDEX "public"."IDX_gitlab_issues_unique"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_gitlab_issues_status"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_gitlab_issues_config"`);

        // Drop foreign keys
        await queryRunner.query(`ALTER TABLE "gitlab_issues" DROP CONSTRAINT "FK_gitlab_issues_task"`);
        await queryRunner.query(`ALTER TABLE "gitlab_issues" DROP CONSTRAINT "FK_gitlab_issues_assignee"`);
        await queryRunner.query(`ALTER TABLE "gitlab_issues" DROP CONSTRAINT "FK_gitlab_issues_author"`);
        await queryRunner.query(`ALTER TABLE "gitlab_issues" DROP CONSTRAINT "FK_gitlab_issues_config"`);

        // Drop table
        await queryRunner.query(`DROP TABLE "gitlab_issues"`);

        // Drop ENUM types
        await queryRunner.query(`DROP TYPE "public"."gitlab_issues_priority_enum"`);
        await queryRunner.query(`DROP TYPE "public"."gitlab_issues_status_enum"`);
    }
}
