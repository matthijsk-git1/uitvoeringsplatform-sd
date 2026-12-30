import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { log } from '../log/log.js';
import { GebruikOpslag } from './adapters/database/gebruik-opslag.js';
import { GebruikController } from './adapters/http/gebruik.controller.js';
import { GebruikTellen } from './application/gebruik-tellen.js';

/** Tellen of schermen en formulieren gebruikt worden (R-087, ADR-0054). Standaard uit. */
@Module({
  controllers: [GebruikController],
  providers: [
    {
      provide: GebruikTellen,
      inject: [GemeenteDatabases],
      useFactory: (databases: GemeenteDatabases) =>
        new GebruikTellen(new GebruikOpslag(databases), () => new Date().toISOString(), log),
    },
  ],
})
export class GebruikModule {}
