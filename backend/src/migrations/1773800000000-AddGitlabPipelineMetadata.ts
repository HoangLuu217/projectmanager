import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

export class AddGitlabPipelineMetadata1773800000000 implements MigrationInterface {
  name = 'AddGitlabPipelineMetadata1773800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const hasGitlabPipelineId = await queryRunner.hasColumn('gitlab_pipelines', 'gitlab_pipeline_id');
    if (!hasGitlabPipelineId) {
      await queryRunner.addColumn(
        'gitlab_pipelines',
        new TableColumn({
          name: 'gitlab_pipeline_id',
          type: 'int',
          isNullable: true,
        }),
      );
    }

    const hasRef = await queryRunner.hasColumn('gitlab_pipelines', 'ref');
    if (!hasRef) {
      await queryRunner.addColumn(
        'gitlab_pipelines',
        new TableColumn({
          name: 'ref',
          type: 'varchar',
          length: '255',
          isNullable: true,
        }),
      );
    }

    const hasSha = await queryRunner.hasColumn('gitlab_pipelines', 'sha');
    if (!hasSha) {
      await queryRunner.addColumn(
        'gitlab_pipelines',
        new TableColumn({
          name: 'sha',
          type: 'varchar',
          length: '100',
          isNullable: true,
        }),
      );
    }

    const hasWebUrl = await queryRunner.hasColumn('gitlab_pipelines', 'web_url');
    if (!hasWebUrl) {
      await queryRunner.addColumn(
        'gitlab_pipelines',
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
    const hasWebUrl = await queryRunner.hasColumn('gitlab_pipelines', 'web_url');
    if (hasWebUrl) {
      await queryRunner.dropColumn('gitlab_pipelines', 'web_url');
    }

    const hasSha = await queryRunner.hasColumn('gitlab_pipelines', 'sha');
    if (hasSha) {
      await queryRunner.dropColumn('gitlab_pipelines', 'sha');
    }

    const hasRef = await queryRunner.hasColumn('gitlab_pipelines', 'ref');
    if (hasRef) {
      await queryRunner.dropColumn('gitlab_pipelines', 'ref');
    }

    const hasGitlabPipelineId = await queryRunner.hasColumn('gitlab_pipelines', 'gitlab_pipeline_id');
    if (hasGitlabPipelineId) {
      await queryRunner.dropColumn('gitlab_pipelines', 'gitlab_pipeline_id');
    }
  }
}
