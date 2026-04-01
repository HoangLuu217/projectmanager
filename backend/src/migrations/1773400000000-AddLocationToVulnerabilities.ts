import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddLocationToVulnerabilities1773400000000 implements MigrationInterface {
    name = 'AddLocationToVulnerabilities1773400000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        const hasLocationFile = await queryRunner.hasColumn("vulnerabilities", "location_file");
        if (!hasLocationFile) {
            await queryRunner.addColumn("vulnerabilities", new TableColumn({
                name: "location_file",
                type: "varchar",
                length: "500",
                isNullable: true,
            }));
        }

        const hasLocationStartLine = await queryRunner.hasColumn("vulnerabilities", "location_start_line");
        if (!hasLocationStartLine) {
            await queryRunner.addColumn("vulnerabilities", new TableColumn({
                name: "location_start_line",
                type: "int",
                isNullable: true,
            }));
        }

        const hasLocationEndLine = await queryRunner.hasColumn("vulnerabilities", "location_end_line");
        if (!hasLocationEndLine) {
            await queryRunner.addColumn("vulnerabilities", new TableColumn({
                name: "location_end_line",
                type: "int",
                isNullable: true,
            }));
        }

        const hasReferenceUrl = await queryRunner.hasColumn("vulnerabilities", "reference_url");
        if (!hasReferenceUrl) {
            await queryRunner.addColumn("vulnerabilities", new TableColumn({
                name: "reference_url",
                type: "varchar",
                length: "1000",
                isNullable: true,
            }));
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const hasReferenceUrl = await queryRunner.hasColumn("vulnerabilities", "reference_url");
        if (hasReferenceUrl) {
            await queryRunner.dropColumn("vulnerabilities", "reference_url");
        }

        const hasLocationEndLine = await queryRunner.hasColumn("vulnerabilities", "location_end_line");
        if (hasLocationEndLine) {
            await queryRunner.dropColumn("vulnerabilities", "location_end_line");
        }

        const hasLocationStartLine = await queryRunner.hasColumn("vulnerabilities", "location_start_line");
        if (hasLocationStartLine) {
            await queryRunner.dropColumn("vulnerabilities", "location_start_line");
        }

        const hasLocationFile = await queryRunner.hasColumn("vulnerabilities", "location_file");
        if (hasLocationFile) {
            await queryRunner.dropColumn("vulnerabilities", "location_file");
        }
    }
}
