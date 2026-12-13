import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AccessScope, DepartmentType } from '../../common/enums';

function toMysqlEnum(enumObj: Record<string, string>): string {
  const literals = Object.values(enumObj).map((value) => `'${value}'`);
  return `ENUM(${literals.join(', ')})`;
}

export class AddOrgUnitsScopeAndPermissions1700000000007
  implements MigrationInterface
{
  name = 'AddOrgUnitsScopeAndPermissions1700000000007';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.DEPARTMENTS}\`
      MODIFY COLUMN \`type\` ${toMysqlEnum(DepartmentType)} NOT NULL DEFAULT '${DepartmentType.DEPARTMENT}'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      ADD COLUMN \`institute_id\` INT UNSIGNED NULL AFTER \`role_id\`,
      ADD COLUMN \`office_id\` INT UNSIGNED NULL AFTER \`department_id\`,
      ADD COLUMN \`access_scope\` ${toMysqlEnum(AccessScope)} NULL AFTER \`office_id\`,
      ADD COLUMN \`permissions\` JSON NULL AFTER \`access_scope\`,
      ADD INDEX \`IDX_users_institute_id\` (\`institute_id\`),
      ADD INDEX \`IDX_users_office_id\` (\`office_id\`),
      ADD CONSTRAINT \`FK_users_institute\` FOREIGN KEY (\`institute_id\`)
        REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL,
      ADD CONSTRAINT \`FK_users_office\` FOREIGN KEY (\`office_id\`)
        REFERENCES \`${TABLE_NAMES.DEPARTMENTS}\` (\`id\`) ON DELETE SET NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.USERS}\`
      DROP FOREIGN KEY \`FK_users_office\`,
      DROP FOREIGN KEY \`FK_users_institute\`,
      DROP INDEX \`IDX_users_office_id\`,
      DROP INDEX \`IDX_users_institute_id\`,
      DROP COLUMN \`permissions\`,
      DROP COLUMN \`access_scope\`,
      DROP COLUMN \`office_id\`,
      DROP COLUMN \`institute_id\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.DEPARTMENTS}\`
      MODIFY COLUMN \`type\` ENUM('INSTITUTE', 'DEPARTMENT', 'OFFICE') NOT NULL DEFAULT 'DEPARTMENT'
    `);
  }
}
