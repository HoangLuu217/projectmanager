import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class RepairGitlabMrIid1775200000000 implements MigrationInterface {
  name = 'RepairGitlabMrIid1775200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasGitlabMrIid = await queryRunner.hasColumn('gitlab_merge_requests', 'gitlab_mr_iid');
    if (!hasGitlabMrIid) {
      await queryRunner.addColumn(
        'gitlab_merge_requests',
        new TableColumn({
          name: 'gitlab_mr_iid',
          type: 'int',
          isNullable: true,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasGitlabMrIid = await queryRunner.hasColumn('gitlab_merge_requests', 'gitlab_mr_iid');
    if (hasGitlabMrIid) {
      await queryRunner.dropColumn('gitlab_merge_requests', 'gitlab_mr_iid');
    }
  }
}
