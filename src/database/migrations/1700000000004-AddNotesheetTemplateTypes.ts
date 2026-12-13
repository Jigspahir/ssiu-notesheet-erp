import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { NotesheetType } from '../../common/enums';

function toMysqlEnum(values: readonly string[]): string {
  return `ENUM(${values.map((v) => `'${v}'`).join(', ')})`;
}

export class AddNotesheetTemplateTypes1700000000004
  implements MigrationInterface
{
  name = 'AddNotesheetTemplateTypes1700000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`notesheet_type\` ${toMysqlEnum(Object.values(NotesheetType))} NOT NULL DEFAULT '${NotesheetType.ACADEMIC}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const previousTypes = Object.values(NotesheetType).filter(
      (t) =>
        t !== NotesheetType.REMUNERATION_TA &&
        t !== NotesheetType.REIMBURSEMENT_FUND_TRANSFER,
    );

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`notesheet_type\` ${toMysqlEnum(previousTypes)} NOT NULL DEFAULT '${NotesheetType.ACADEMIC}'
    `);
  }
}
