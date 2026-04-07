import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddGitlabMergeRequestMetadata1775100000000 implements MigrationInterface {
  name = 'AddGitlabMergeRequestMetadata1775100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const columns: TableColumn[] = [
      new TableColumn({
        name: 'author_name',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'author_username',
        type: 'varchar',
        length: '255',
        isNullable: true,
      }),
      new TableColumn({
        name: 'author_avatar_url',
        type: 'varchar',
        length: '1000',
        isNullable: true,
      }),
      new TableColumn({
        name: 'comment_count',
        type: 'int',
        isNullable: false,
        default: 0,
      }),
      new TableColumn({
        name: 'pipeline_status',
        type: 'enum',
        enum: ['SUCCESS', 'FAILED', 'RUNNING'],
        isNullable: true,
      }),
    ];

    for (const column of columns) {
      if (!(await queryRunner.hasColumn('gitlab_merge_requests', column.name))) {
        await queryRunner.addColumn('gitlab_merge_requests', column);
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const columnNames = ['pipeline_status', 'comment_count', 'author_avatar_url', 'author_username', 'author_name'];

    for (const columnName of columnNames) {
      if (await queryRunner.hasColumn('gitlab_merge_requests', columnName)) {
        await queryRunner.dropColumn('gitlab_merge_requests', columnName);
      }
    }
  }
}