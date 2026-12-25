import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { AcademicCalendarEventType } from '../../../common/enums';
import { Department, University } from '../../core/entities';

@Entity({ name: TABLE_NAMES.ACADEMIC_CALENDAR_EVENTS })
@Index('IDX_acad_cal_univ_dates', [
  'universityId',
  'startDate',
  'endDate',
  'isDeleted',
])
export class AcademicCalendarEvent extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({
    name: 'department_id',
    type: 'int',
    unsigned: true,
    nullable: true,
  })
  departmentId: number | null;

  @ManyToOne(() => Department, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'department_id' })
  department: Department | null;

  @Column({ type: 'varchar', length: 180 })
  title: string;

  @Column({
    name: 'event_type',
    type: 'varchar',
    length: 30,
    default: AcademicCalendarEventType.HOLIDAY,
  })
  eventType: AcademicCalendarEventType;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({ name: 'blocks_attendance', type: 'boolean', default: true })
  blocksAttendance: boolean;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ name: 'is_deleted', type: 'boolean', default: false })
  isDeleted: boolean;
}
