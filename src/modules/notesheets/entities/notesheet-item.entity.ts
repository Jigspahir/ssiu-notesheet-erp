import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { DECIMAL_PRECISION, TABLE_NAMES } from '../../../common/constants';
import { BaseTenantEntity } from '../../../common/entities';
import { NotesheetItemType } from '../../../common/enums';
import { University } from '../../core/entities';
import { Notesheet } from './notesheet.entity';

@Entity({ name: TABLE_NAMES.NOTESHEET_ITEMS })
@Index(['universityId', 'notesheetId', 'srNo'])
export class NotesheetItem extends BaseTenantEntity {
  @ManyToOne(() => University, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'university_id' })
  university: University;

  @Index()
  @Column({ name: 'notesheet_id', type: 'int', unsigned: true })
  notesheetId: number;

  @ManyToOne(() => Notesheet, (notesheet) => notesheet.items, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'notesheet_id' })
  notesheet: Notesheet;

  @Column({ name: 'sr_no', type: 'int', unsigned: true })
  srNo: number;

  @Column({
    name: 'item_type',
    type: 'enum',
    enum: NotesheetItemType,
    default: NotesheetItemType.GENERAL,
  })
  itemType: NotesheetItemType;

  @Column({ name: 'item_description', type: 'varchar', length: 500 })
  itemDescription: string;

  @Column({
    type: 'decimal',
    precision: DECIMAL_PRECISION.QUANTITY.precision,
    scale: DECIMAL_PRECISION.QUANTITY.scale,
  })
  qty: string;

  @Column({ name: 'unit_label', type: 'varchar', length: 50, nullable: true })
  unitLabel: string | null;

  @Column({
    name: 'unit_rate',
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
  })
  unitRate: string;

  @Column({ name: 'expert_name', type: 'varchar', length: 200, nullable: true })
  expertName: string | null;

  @Column({ name: 'expert_details', type: 'varchar', length: 350, nullable: true })
  expertDetails: string | null;

  @Column({
    name: 'honorarium_amount',
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
    nullable: true,
  })
  honorariumAmount: string | null;

  @Column({
    name: 'travel_distance_km',
    type: 'decimal',
    precision: DECIMAL_PRECISION.QUANTITY.precision,
    scale: DECIMAL_PRECISION.QUANTITY.scale,
    nullable: true,
  })
  travelDistanceKm: string | null;

  @Column({
    name: 'ta_rate_per_km',
    type: 'decimal',
    precision: DECIMAL_PRECISION.QUANTITY.precision,
    scale: DECIMAL_PRECISION.QUANTITY.scale,
    nullable: true,
  })
  taRatePerKm: string | null;

  @Column({
    name: 'ta_amount',
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
    nullable: true,
  })
  taAmount: string | null;

  @Column({
    name: 'total_amount',
    type: 'decimal',
    precision: DECIMAL_PRECISION.MONEY.precision,
    scale: DECIMAL_PRECISION.MONEY.scale,
  })
  totalAmount: string;
}
