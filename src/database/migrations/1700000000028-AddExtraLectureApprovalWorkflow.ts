import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { applyAcademicGovernanceSchemaUpgrades } from '../../modules/academic/academic-schema.helper';

export class AddExtraLectureApprovalWorkflow1700000000028
  implements MigrationInterface
{
  name = 'AddExtraLectureApprovalWorkflow1700000000028';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await applyAcademicGovernanceSchemaUpgrades(queryRunner);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ATTENDANCE_OVERRIDE_REQUESTS}\``,
    );
  }
}
