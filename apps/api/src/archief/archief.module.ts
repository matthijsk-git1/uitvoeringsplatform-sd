import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { BewaringOpslag } from './adapters/database/bewaring-opslag.js';
import { BewaringAfleiden } from './application/bewaring-afleiden.js';

// De context archief (ADR-0040, optie 4A): de bewaring van een zaak, afgeleid. De module schrijft in fase B niets en
// heeft geen eigen route: wmo-melding vraagt de bewaring via zijn poort `Bewaringlezer` en voegt haar bij de zaak,
// de documenten en "mijn zaak". Archief kent wmo-melding en wmo-aanvraag (hun tabellen, in de eigen adapter); zij
// kennen archief niet, alleen de samenstelling in wmo-melding.module.ts.
@Module({
  providers: [
    {
      provide: BewaringAfleiden,
      useFactory: (databases: GemeenteDatabases) => new BewaringAfleiden(new BewaringOpslag(databases)),
      inject: [GemeenteDatabases],
    },
  ],
  exports: [BewaringAfleiden],
})
export class ArchiefModule {}
