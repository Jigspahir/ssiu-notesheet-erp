import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AttachmentCategory } from '../../common/enums';

function toMysqlEnum(values: readonly string[]): string {
  return `ENUM(${values.map((v) => `'${v}'`).join(', ')})`;
}

export class AddFundTransferAndBosEnclosures1700000000003
  implements MigrationInterface
{
  name = 'AddFundTransferAndBosEnclosures1700000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      ADD COLUMN \`fund_transfer_details\` JSON NULL AFTER \`budget_status\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_ATTACHMENTS}\`
      MODIFY COLUMN \`category\` ${toMysqlEnum(Object.values(AttachmentCategory))} NOT NULL DEFAULT '${AttachmentCategory.SUPPORTING_DOCUMENT}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const previousCategories = Object.values(AttachmentCategory).filter(
      (cat) =>
        cat !== AttachmentCategory.TA_DA_HONORARIUM_BILL &&
        cat !== AttachmentCategory.CANCELLED_CHEQUE_PASSBOOK &&
        cat !== AttachmentCategory.RC_VEHICLE_PROOF,
    );

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_ATTACHMENTS}\`
      MODIFY COLUMN \`category\` ${toMysqlEnum(previousCategories)} NOT NULL DEFAULT '${AttachmentCategory.SUPPORTING_DOCUMENT}'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEETS}\`
      DROP COLUMN \`fund_transfer_details\`
    `);
  }
}
