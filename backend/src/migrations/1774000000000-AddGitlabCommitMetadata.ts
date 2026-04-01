import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddGitlabCommitMetadata1774000000000 implements MigrationInterface {
  name = 'AddGitlabCommitMetadata1774000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasShortHash = await queryRunner.hasColumn('gitlab_commits', 'short_hash');
    if (!hasShortHash) {
      await queryRunner.addColumn(
        'gitlab_commits',
        new TableColumn({
          name: 'short_hash',
          type: 'varchar',
          length: '20',
          isNullable: true,
        }),
      );
    }

    const hasTitle = await queryRunner.hasColumn('gitlab_commits', 'title');
    if (!hasTitle) {
      await queryRunner.addColumn(
        'gitlab_commits',
        new TableColumn({
          name: 'title',
          type: 'varchar',
          length: '255',
          isNullable: true,
        }),
      );
    }

    const hasAuthorName = await queryRunner.hasColumn('gitlab_commits', 'author_name');
    if (!hasAuthorName) {
      await queryRunner.addColumn(
        'gitlab_commits',
        new TableColumn({
          name: 'author_name',
          type: 'varchar',
          length: '255',
          isNullable: true,
        }),
      );
    }

    const hasAuthorEmail = await queryRunner.hasColumn('gitlab_commits', 'author_email');
    if (!hasAuthorEmail) {
      await queryRunner.addColumn(
        'gitlab_commits',
        new TableColumn({
          name: 'author_email',
          type: 'varchar',
          length: '255',
          isNullable: true,
        }),
      );
    }

    const hasWebUrl = await queryRunner.hasColumn('gitlab_commits', 'web_url');
    if (!hasWebUrl) {
      await queryRunner.addColumn(
        'gitlab_commits',
        new TableColumn({
          name: 'web_url',
          type: 'varchar',
          length: '1000',
          isNullable: true,
        }),
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const hasWebUrl = await queryRunner.hasColumn('gitlab_commits', 'web_url');
    if (hasWebUrl) {
      await queryRunner.dropColumn('gitlab_commits', 'web_url');
    }

    const hasAuthorEmail = await queryRunner.hasColumn('gitlab_commits', 'author_email');
    if (hasAuthorEmail) {
      await queryRunner.dropColumn('gitlab_commits', 'author_email');
    }

    const hasAuthorName = await queryRunner.hasColumn('gitlab_commits', 'author_name');
    if (hasAuthorName) {
      await queryRunner.dropColumn('gitlab_commits', 'author_name');
    }

    const hasTitle = await queryRunner.hasColumn('gitlab_commits', 'title');
    if (hasTitle) {
      await queryRunner.dropColumn('gitlab_commits', 'title');
    }

    const hasShortHash = await queryRunner.hasColumn('gitlab_commits', 'short_hash');
    if (hasShortHash) {
      await queryRunner.dropColumn('gitlab_commits', 'short_hash');
    }
  }
}
