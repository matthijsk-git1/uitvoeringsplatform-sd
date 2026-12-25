import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { log } from '../log/log.js';
import { InlogOpslag } from './adapters/database/inlog-opslag.js';
import { InlogVastleggen } from './application/inlog-vastleggen.js';
import { IkController } from './ik.controller.js';

@Module({
  controllers: [IkController],
  providers: [
    {
      provide: InlogVastleggen,
      inject: [GemeenteDatabases],
      useFactory: (databases: GemeenteDatabases) => new InlogVastleggen(new InlogOpslag(databases), log),
    },
  ],
})
export class IkModule {}
