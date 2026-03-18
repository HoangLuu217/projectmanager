import { MigrationInterface, QueryRunner } from "typeorm";

export class InitDB1772280738785 implements MigrationInterface {
    name = 'InitDB1772280738785'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."vulnerabilities_severity_enum" AS ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW')`);
        await queryRunner.query(`CREATE TYPE "public"."vulnerabilities_status_enum" AS ENUM('OPEN', 'IN_PROGRESS', 'FIXED', 'VERIFIED')`);
        await queryRunner.query(`CREATE TABLE "vulnerabilities" ("id" SERIAL NOT NULL, "gitlab_config_id" integer NOT NULL, "title" character varying(500) NOT NULL, "description" text, "severity" "public"."vulnerabilities_severity_enum" NOT NULL, "status" "public"."vulnerabilities_status_enum" NOT NULL DEFAULT 'OPEN', "assigned_to" integer, "due_date" date, "detected_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_ee96a1a8d70c431bc2d86485502" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."team_members_role_enum" AS ENUM('MENTOR', 'EMPLOYEE', 'INTERN')`);
        await queryRunner.query(`CREATE TABLE "team_members" ("id" SERIAL NOT NULL, "team_id" integer NOT NULL, "user_id" integer NOT NULL, "role" "public"."team_members_role_enum" NOT NULL, "joined_at" TIMESTAMP NOT NULL DEFAULT now(), "left_at" TIMESTAMP, CONSTRAINT "UQ_1d3c06a8217a8785e2af0ec4ab8" UNIQUE ("team_id", "user_id"), CONSTRAINT "PK_ca3eae89dcf20c9fd95bf7460aa" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."team_member_permissions_permission_enum" AS ENUM('VIEW_TASK', 'CREATE_TASK', 'UPDATE_TASK', 'DELETE_TASK', 'REVIEW_MR', 'MERGE_MR', 'MANAGE_INTERN')`);
        await queryRunner.query(`CREATE TABLE "team_member_permissions" ("id" SERIAL NOT NULL, "team_member_id" integer NOT NULL, "permission" "public"."team_member_permissions_permission_enum" NOT NULL, CONSTRAINT "UQ_3fe177b83818adebf791f988287" UNIQUE ("team_member_id", "permission"), CONSTRAINT "PK_90a5896a160308db591f9bf2df0" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."tasks_status_enum" AS ENUM('NOT_STARTED', 'IN_PROGRESS', 'IN_CODE_REVIEW', 'IN_TEST', 'DONE')`);
        await queryRunner.query(`CREATE TYPE "public"."tasks_priority_enum" AS ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')`);
        await queryRunner.query(`CREATE TABLE "tasks" ("id" SERIAL NOT NULL, "sprint_id" integer, "project_id" integer NOT NULL, "title" character varying(500) NOT NULL, "description" text, "status" "public"."tasks_status_enum" NOT NULL DEFAULT 'NOT_STARTED', "priority" "public"."tasks_priority_enum" NOT NULL DEFAULT 'MEDIUM', "assigned_to" integer, "created_by" integer NOT NULL, "due_date" date, "gitlab_mr_url" character varying(500), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_8d12ff38fcc62aaba2cab748772" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('ADMIN', 'MEMBER')`);
        await queryRunner.query(`CREATE TABLE "users" ("id" SERIAL NOT NULL, "email" character varying(255) NOT NULL, "full_name" character varying(255) NOT NULL, "avatar_url" character varying(500), "role" "public"."users_role_enum" NOT NULL DEFAULT 'MEMBER', "gitlab_user_id" integer, "is_active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."user_providers_provider_enum" AS ENUM('google', 'gitlab', 'local')`);
        await queryRunner.query(`CREATE TABLE "user_providers" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "provider" "public"."user_providers_provider_enum" NOT NULL, "provider_id" character varying(255), "provider_email" character varying(255), "access_token" character varying(500), "access_token_expires_at" TIMESTAMP, "refresh_token" character varying(500), "token_expires_at" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_user_providers" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_user_provider_unique" ON "user_providers" ("user_id", "provider")`);
        await queryRunner.query(`ALTER TABLE "user_providers" ADD CONSTRAINT "FK_user_providers_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`CREATE TABLE "teams" ("id" SERIAL NOT NULL, "project_id" integer NOT NULL, "name" character varying(255) NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_7e5523774a38b08a6236d322403" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."task_history_field_name_enum" AS ENUM('status', 'assignee', 'priority', 'title', 'description', 'sprint', 'due_date')`);
        await queryRunner.query(`CREATE TABLE "task_history" ("id" SERIAL NOT NULL, "task_id" integer NOT NULL, "changed_by" integer NOT NULL, "field_name" "public"."task_history_field_name_enum" NOT NULL, "old_value" text, "new_value" text, "changed_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_716670443aea4a2f4a599bb7c53" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."sprints_status_enum" AS ENUM('PLANNING', 'ACTIVE', 'COMPLETED')`);
        await queryRunner.query(`CREATE TABLE "sprints" ("id" SERIAL NOT NULL, "project_id" integer NOT NULL, "name" character varying(255) NOT NULL, "goal" text, "start_date" date NOT NULL, "end_date" date NOT NULL, "status" "public"."sprints_status_enum" NOT NULL DEFAULT 'PLANNING', "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "CHK_1620266281f380b8a947596672" CHECK ("end_date" > "start_date"), CONSTRAINT "PK_6800aa2e0f508561812c4b9afb4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "task_comments" ("id" SERIAL NOT NULL, "task_id" integer NOT NULL, "user_id" integer NOT NULL, "content" text NOT NULL, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_83b99b0b03db29d4cafcb579b77" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "quality_scores" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "project_id" integer NOT NULL, "week_start_date" date NOT NULL, "coverage_score" double precision DEFAULT '0', "build_pass_rate" double precision DEFAULT '0', "avg_mr_review_time_hours" double precision DEFAULT '0', "total_score" double precision DEFAULT '0', "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_7d7ba979c5baae427a8174f825e" UNIQUE ("user_id", "project_id", "week_start_date"), CONSTRAINT "PK_2506915e66caf50d828c1093d24" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."projects_status_enum" AS ENUM('ACTIVE', 'ARCHIVED')`);
        await queryRunner.query(`CREATE TYPE "public"."projects_visibility_enum" AS ENUM('PUBLIC', 'INTERNAL', 'PRIVATE')`);
        await queryRunner.query(`CREATE TABLE "projects" ("id" SERIAL NOT NULL, "name" character varying(255) NOT NULL, "description" text, "status" "public"."projects_status_enum" NOT NULL DEFAULT 'ACTIVE', "visibility" "public"."projects_visibility_enum" NOT NULL DEFAULT 'INTERNAL', "created_by" integer NOT NULL, "gitlab_project_id" character varying(100), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6271df0a7aed1d6c0691ce6ac50" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."project_members_role_enum" AS ENUM('OWNER', 'MENTOR', 'DEVELOPER', 'VIEWER')`);
        await queryRunner.query(`CREATE TABLE "project_members" ("id" SERIAL NOT NULL, "project_id" integer NOT NULL, "user_id" integer NOT NULL, "role" "public"."project_members_role_enum" NOT NULL, "joined_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_b3f491d3a3f986106d281d8eb4b" UNIQUE ("project_id", "user_id"), CONSTRAINT "PK_0b2f46f804be4aea9234c78bcc9" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."project_member_permissions_permission_enum" AS ENUM('VIEW_PROJECT', 'VIEW_TASK', 'CREATE_TASK', 'UPDATE_TASK', 'DELETE_TASK', 'REVIEW_MR', 'MERGE_MR', 'CREATE_SPRINT', 'UPDATE_SPRINT', 'DELETE_SPRINT', 'VIEW_QUALITY_SCORE', 'VIEW_SECURITY', 'MANAGE_MEMBER')`);
        await queryRunner.query(`CREATE TABLE "project_member_permissions" ("id" SERIAL NOT NULL, "project_member_id" integer NOT NULL, "permission" "public"."project_member_permissions_permission_enum" NOT NULL, CONSTRAINT "UQ_2143edae66437d69cb856c979aa" UNIQUE ("project_member_id", "permission"), CONSTRAINT "PK_0edb3ec871e444d692fd1ae6bfb" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."notifications_type_enum" AS ENUM('TASK_ASSIGNED', 'MR_REVIEW', 'VULNERABILITY_FOUND', 'SPRINT_DEADLINE', 'BUILD_FAILED', 'VULNERABILITY_OVERDUE', 'TASK_COMMENTED', 'JOIN_REQUEST')`);
        await queryRunner.query(`CREATE TYPE "public"."notifications_ref_table_enum" AS ENUM('TASK', 'VULNERABILITY', 'SPRINT', 'MERGE_REQUEST')`);
        await queryRunner.query(`CREATE TABLE "notifications" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "type" "public"."notifications_type_enum" NOT NULL, "title" character varying(500) NOT NULL, "content" text NOT NULL, "is_read" boolean NOT NULL DEFAULT false, "ref_id" character varying(100), "ref_table" "public"."notifications_ref_table_enum", "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."join_requests_status_enum" AS ENUM('PENDING', 'APPROVED', 'REJECTED')`);
        await queryRunner.query(`CREATE TYPE "public"."join_requests_requested_role_enum" AS ENUM('owner', 'mentor', 'developer', 'viewer')`);
        await queryRunner.query(`CREATE TABLE "join_requests" ("id" SERIAL NOT NULL, "user_id" integer NOT NULL, "project_id" integer NOT NULL, "message" character varying(500), "requested_role" "public"."join_requests_requested_role_enum" NOT NULL DEFAULT 'developer', "status" "public"."join_requests_status_enum" NOT NULL DEFAULT 'PENDING', "approval_token" character varying(255), "token_expired_at" TIMESTAMP, "reviewed_by" integer, "reviewed_at" TIMESTAMP, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_b42d815226db130d22c426cddf8" UNIQUE ("user_id", "project_id"), CONSTRAINT "PK_3584a09620923a5aaf7de782f0d" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."gitlab_pipelines_status_enum" AS ENUM('SUCCESS', 'FAILED', 'RUNNING')`);
        await queryRunner.query(`CREATE TABLE "gitlab_pipelines" ("id" SERIAL NOT NULL, "gitlab_config_id" integer NOT NULL, "status" "public"."gitlab_pipelines_status_enum" NOT NULL, "coverage" double precision, "duration_seconds" integer, "ran_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_e0135a40b14cbc69c27a5516a06" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TYPE "public"."gitlab_merge_requests_status_enum" AS ENUM('OPEN', 'MERGED', 'CLOSED')`);
        await queryRunner.query(`CREATE TABLE "gitlab_merge_requests" ("id" SERIAL NOT NULL, "gitlab_config_id" integer NOT NULL, "title" character varying(500) NOT NULL, "status" "public"."gitlab_merge_requests_status_enum" NOT NULL DEFAULT 'OPEN', "author_id" integer, "task_id" integer, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "merged_at" TIMESTAMP, "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_210516acc0028c80a527710c6ae" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "gitlab_configs" ("id" SERIAL NOT NULL, "project_id" integer NOT NULL, "gitlab_repo_url" character varying(500) NOT NULL, "access_token" character varying(500) NOT NULL, "repo_id" character varying(100) NOT NULL, "last_synced_at" TIMESTAMP, "updated_at" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_cec64d7a2174dc12c2104f6461b" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "gitlab_commits" ("id" SERIAL NOT NULL, "gitlab_config_id" integer NOT NULL, "commit_hash" character varying(100) NOT NULL, "message" text NOT NULL, "author_id" integer, "task_id" integer, "committed_at" TIMESTAMP NOT NULL, CONSTRAINT "UQ_68ab694056e3e78f278e8687721" UNIQUE ("commit_hash"), CONSTRAINT "PK_88812bfa22e8e8d9a3b06c5d3aa" PRIMARY KEY ("id"))`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE "gitlab_commits"`);
        await queryRunner.query(`DROP TABLE "gitlab_configs"`);
        await queryRunner.query(`DROP TABLE "gitlab_merge_requests"`);
        await queryRunner.query(`DROP TYPE "public"."gitlab_merge_requests_status_enum"`);
        await queryRunner.query(`DROP TABLE "gitlab_pipelines"`);
        await queryRunner.query(`DROP TYPE "public"."gitlab_pipelines_status_enum"`);
        await queryRunner.query(`DROP TABLE "join_requests"`);
        await queryRunner.query(`DROP TYPE "public"."join_requests_requested_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."join_requests_status_enum"`);
        await queryRunner.query(`DROP TABLE "notifications"`);
        await queryRunner.query(`DROP TYPE "public"."notifications_ref_table_enum"`);
        await queryRunner.query(`DROP TYPE "public"."notifications_type_enum"`);
        await queryRunner.query(`DROP TABLE "project_member_permissions"`);
        await queryRunner.query(`DROP TYPE "public"."project_member_permissions_permission_enum"`);
        await queryRunner.query(`DROP TABLE "project_members"`);
        await queryRunner.query(`DROP TYPE "public"."project_members_role_enum"`);
        await queryRunner.query(`DROP TABLE "projects"`);
        await queryRunner.query(`DROP TYPE "public"."projects_visibility_enum"`);
        await queryRunner.query(`DROP TYPE "public"."projects_status_enum"`);
        await queryRunner.query(`DROP TABLE "quality_scores"`);
        await queryRunner.query(`DROP TABLE "task_comments"`);
        await queryRunner.query(`DROP TABLE "sprints"`);
        await queryRunner.query(`DROP TYPE "public"."sprints_status_enum"`);
        await queryRunner.query(`DROP TABLE "task_history"`);
        await queryRunner.query(`DROP TYPE "public"."task_history_field_name_enum"`);
        await queryRunner.query(`DROP TABLE "teams"`);
        await queryRunner.query(`ALTER TABLE "user_providers" DROP CONSTRAINT "FK_user_providers_user"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_user_provider_unique"`);
        await queryRunner.query(`DROP TABLE "user_providers"`);
        await queryRunner.query(`DROP TYPE "public"."user_providers_provider_enum"`);
        await queryRunner.query(`DROP TABLE "users"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum"`);
        await queryRunner.query(`DROP TABLE "tasks"`);
        await queryRunner.query(`DROP TYPE "public"."tasks_priority_enum"`);
        await queryRunner.query(`DROP TYPE "public"."tasks_status_enum"`);
        await queryRunner.query(`DROP TABLE "team_member_permissions"`);
        await queryRunner.query(`DROP TYPE "public"."team_member_permissions_permission_enum"`);
        await queryRunner.query(`DROP TABLE "team_members"`);
        await queryRunner.query(`DROP TYPE "public"."team_members_role_enum"`);
        await queryRunner.query(`DROP TABLE "vulnerabilities"`);
        await queryRunner.query(`DROP TYPE "public"."vulnerabilities_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."vulnerabilities_severity_enum"`);
    }

}
