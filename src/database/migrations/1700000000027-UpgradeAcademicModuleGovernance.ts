import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { applyAcademicGovernanceSchemaUpgrades } from '../../modules/academic/academic-schema.helper';

export class UpgradeAcademicModuleGovernance1700000000027
  implements MigrationInterface
{
  name = 'UpgradeAcademicModuleGovernance1700000000027';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await applyAcademicGovernanceSchemaUpgrades(queryRunner);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ATTENDANCE_AUDIT_LOGS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.FACULTY_WORKLOAD_RULES}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.BOS_SYLLABUS_VERSIONS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_CALENDAR_EVENTS}\``,
    );
  }
}
