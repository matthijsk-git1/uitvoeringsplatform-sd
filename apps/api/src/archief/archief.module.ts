import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { BewaringOpslag } from './adapters/database/bewaring-opslag.js';
import { nuAlsTijdstip, vandaagInNederland } from '../klok.js';
import { VernietigingslijstOpslag } from './adapters/database/vernietigingslijst-opslag.js';
import { VernietigingslijstController } from './adapters/http/vernietigingslijst.controller.js';
import { BewaringAfleiden } from './application/bewaring-afleiden.js';
import { VernietigingOordelen, VernietigingslijstBekijken } from './application/vernietigingslijst.js';

// De context archief (ADR-0040, optie 4A): de bewaring van een zaak, afgeleid. Daarvoor heeft de module geen eigen
// route: wmo-melding vraagt de bewaring via zijn poort `Bewaringlezer` en voegt haar bij de zaak, de documenten en
// "mijn zaak". De vernietigingslijst en het oordeel van de teamleider (R-035; ADR-0041) hebben wel eigen routes; de
// module schrijft daar alleen het oordeel en de auditregels. Vernietigen doet de API niet (R-036). Archief kent wmo-melding en wmo-aanvraag (hun tabellen, in de eigen adapter); zij
// kennen archief niet, alleen de samenstelling in wmo-melding.module.ts.
@Module({
  controllers: [VernietigingslijstController],
  providers: [
    {
      provide: VernietigingslijstOpslag,
      useFactory: (databases: GemeenteDatabases) => new VernietigingslijstOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: VernietigingslijstBekijken,
      useFactory: (opslag: VernietigingslijstOpslag) =>
        new VernietigingslijstBekijken(opslag, () => vandaagInNederland()),
      inject: [VernietigingslijstOpslag],
    },
    {
      provide: VernietigingOordelen,
      useFactory: (opslag: VernietigingslijstOpslag) => new VernietigingOordelen(opslag, () => nuAlsTijdstip()),
      inject: [VernietigingslijstOpslag],
    },
    {
      provide: BewaringAfleiden,
      useFactory: (databases: GemeenteDatabases) => new BewaringAfleiden(new BewaringOpslag(databases)),
      inject: [GemeenteDatabases],
    },
  ],
  exports: [BewaringAfleiden],
})
export class ArchiefModule {}
