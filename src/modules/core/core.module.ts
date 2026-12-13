import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoreDepartmentsController } from './core-departments.controller';
import { CORE_ENTITIES } from './entities';

@Module({
  imports: [TypeOrmModule.forFeature([...CORE_ENTITIES])],
  controllers: [CoreDepartmentsController],
  exports: [TypeOrmModule],
})
export class CoreModule {}
