import { MigrationInterface, QueryRunner } from 'typeorm';
import { TABLE_NAMES } from '../../common/constants';
import { ACADEMIC_MODULE_DDL } from '../../modules/academic/academic-schema.helper';

export class CreateAcademicModuleTables1700000000026
  implements MigrationInterface
{
  name = 'CreateAcademicModuleTables1700000000026';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const ddl of ACADEMIC_MODULE_DDL) {
      await queryRunner.query(ddl);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_MATERIALS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ATTENDANCE_RECORDS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_TIMETABLE}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_SUBJECTS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.STUDENT_ENROLLMENTS}\``,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS \`${TABLE_NAMES.ACADEMIC_BATCHES}\``,
    );
  }
}
