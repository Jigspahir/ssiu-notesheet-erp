import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { NotesheetAction, NotesheetStatus } from '../../common/enums';

function toMysqlEnum(values: readonly string[]): string {
  return `ENUM(${values.map((v) => `'${v}'`).join(', ')})`;
}

export class AddHoldAndResubmitEnums1700000000001 implements MigrationInterface {
  name = 'AddHoldAndResubmitEnums1700000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`status\` ${toMysqlEnum(Object.values(NotesheetStatus))} NOT NULL DEFAULT '${NotesheetStatus.DRAFT}'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      MODIFY COLUMN \`action\` ${toMysqlEnum(Object.values(NotesheetAction))} NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const previousStatuses = Object.values(NotesheetStatus).filter(
      (s) => s !== NotesheetStatus.ON_HOLD,
    );
    const previousActions = Object.values(NotesheetAction).filter(
      (a) =>
        a !== NotesheetAction.HELD &&
        a !== NotesheetAction.RESUBMITTED &&
        a !== NotesheetAction.FORWARDED,
    );

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      MODIFY COLUMN \`status\` ${toMysqlEnum(previousStatuses)} NOT NULL DEFAULT '${NotesheetStatus.DRAFT}'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_HISTORY}\`
      MODIFY COLUMN \`action\` ${toMysqlEnum(previousActions)} NOT NULL
    `);
  }
}
