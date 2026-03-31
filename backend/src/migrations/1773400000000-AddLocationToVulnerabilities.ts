import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddLocationToVulnerabilities1773400000000 implements MigrationInterface {
    name = 'AddLocationToVulnerabilities1773400000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.addColumn("vulnerabilities", new TableColumn({
            name: "location_file",
            type: "varchar",
            length: "500",
            isNullable: true,
        }));
        await queryRunner.addColumn("vulnerabilities", new TableColumn({
            name: "location_start_line",
            type: "int",
            isNullable: true,
        }));
        await queryRunner.addColumn("vulnerabilities", new TableColumn({
            name: "location_end_line",
            type: "int",
            isNullable: true,
        }));
        await queryRunner.addColumn("vulnerabilities", new TableColumn({
            name: "reference_url",
            type: "varchar",
            length: "1000",
            isNullable: true,
        }));
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.dropColumn("vulnerabilities", "reference_url");
        await queryRunner.dropColumn("vulnerabilities", "location_end_line");
        await queryRunner.dropColumn("vulnerabilities", "location_start_line");
        await queryRunner.dropColumn("vulnerabilities", "location_file");
    }
}
