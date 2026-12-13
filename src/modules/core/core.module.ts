import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CORE_ENTITIES } from './entities';

@Module({
  imports: [TypeOrmModule.forFeature([...CORE_ENTITIES])],
  exports: [TypeOrmModule],
})
export class CoreModule {}
