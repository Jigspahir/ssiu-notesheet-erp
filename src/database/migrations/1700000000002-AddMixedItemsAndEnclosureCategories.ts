import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { AttachmentCategory, NotesheetItemType } from '../../common/enums';

function toMysqlEnum(values: readonly string[]): string {
  return `ENUM(${values.map((v) => `'${v}'`).join(', ')})`;
}

export class AddMixedItemsAndEnclosureCategories1700000000002
  implements MigrationInterface
{
  name = 'AddMixedItemsAndEnclosureCategories1700000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_ITEMS}\`
      ADD COLUMN \`item_type\` ${toMysqlEnum(Object.values(NotesheetItemType))} NOT NULL DEFAULT '${NotesheetItemType.GENERAL}' AFTER \`sr_no\`,
      ADD COLUMN \`expert_name\` VARCHAR(200) NULL AFTER \`unit_rate\`,
      ADD COLUMN \`expert_details\` VARCHAR(350) NULL AFTER \`expert_name\`,
      ADD COLUMN \`honorarium_amount\` DECIMAL(12, 2) NULL AFTER \`expert_details\`,
      ADD COLUMN \`travel_distance_km\` DECIMAL(10, 2) NULL AFTER \`honorarium_amount\`,
      ADD COLUMN \`ta_rate_per_km\` DECIMAL(10, 2) NULL AFTER \`travel_distance_km\`,
      ADD COLUMN \`ta_amount\` DECIMAL(12, 2) NULL AFTER \`ta_rate_per_km\`
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_ATTACHMENTS}\`
      MODIFY COLUMN \`category\` ${toMysqlEnum(Object.values(AttachmentCategory))} NOT NULL DEFAULT '${AttachmentCategory.SUPPORTING_DOCUMENT}'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const previousCategories = Object.values(AttachmentCategory).filter(
      (cat) =>
        cat !== AttachmentCategory.FUND_TRANSFER_FORM &&
        cat !== AttachmentCategory.CHEQUE_RC_PROOF,
    );

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_ATTACHMENTS}\`
      MODIFY COLUMN \`category\` ${toMysqlEnum(previousCategories)} NOT NULL DEFAULT '${AttachmentCategory.SUPPORTING_DOCUMENT}'
    `);

    await queryRunner.query(`
      ALTER TABLE \`${TABLE_NAMES.NOTESHEET_ITEMS}\`
      DROP COLUMN \`ta_amount\`,
      DROP COLUMN \`ta_rate_per_km\`,
      DROP COLUMN \`travel_distance_km\`,
      DROP COLUMN \`honorarium_amount\`,
      DROP COLUMN \`expert_details\`,
      DROP COLUMN \`expert_name\`,
      DROP COLUMN \`item_type\`
    `);
  }
}
