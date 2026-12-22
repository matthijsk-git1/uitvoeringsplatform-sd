import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../personen/adapters/gesimuleerde-brp.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import { JeugdOpslag } from './adapters/database/jeugd-opslag.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { JeugdPortaalController } from './adapters/http/jeugd-portaal.controller.js';
import { JeugdWerkplekController } from './adapters/http/jeugd-werkplek.controller.js';
import { HmacKindsleutels, leesKindsleutelGeheim } from './adapters/kindsleutel.js';
import { EigenJeugdaanvragen } from './application/eigen-jeugdaanvragen.js';
import { GezagBehandelen } from './application/gezag-behandelen.js';
import { JeugdhulpAanvragen } from './application/jeugdhulp-aanvragen.js';
import { JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';
import { KinderenToetsen } from './application/kinderen-toetsen.js';
import { KinderenTonen } from './application/kinderen-tonen.js';

// De context jeugd (ADR-0042, optie 1A): koppelt de applicatielaag aan de adapters, met expliciete tokens. Zonder
// `GEZAGSBRON` en zonder `KINDSLEUTEL_GEHEIM` start de API niet (ADR-0043; JG-E2).
@Module({
  controllers: [JeugdPortaalController, JeugdWerkplekController],
  providers: [
    { provide: JeugdOpslag, useFactory: (d: GemeenteDatabases) => new JeugdOpslag(d), inject: [GemeenteDatabases] },
    {
      provide: JeugdwerkOpslag,
      useFactory: (d: GemeenteDatabases) => new JeugdwerkOpslag(d),
      inject: [GemeenteDatabases],
    },
    {
      provide: JeugdzakenBehandelen,
      useFactory: (opslag: JeugdwerkOpslag) => new JeugdzakenBehandelen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: JeugdwerkVerdelen,
      useFactory: (opslag: JeugdwerkOpslag) => new JeugdwerkVerdelen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: GezagBehandelen,
      useFactory: (opslag: JeugdwerkOpslag) => new GezagBehandelen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    { provide: HmacKindsleutels, useFactory: () => new HmacKindsleutels(leesKindsleutelGeheim(process.env)) },
    {
      provide: KinderenToetsen,
      useFactory: (databases: GemeenteDatabases, opslag: JeugdOpslag) =>
        new KinderenToetsen(
          kiesGezagsbron(process.env, databases),
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          opslag,
          randomUUID,
        ),
      inject: [GemeenteDatabases, JeugdOpslag],
    },
    {
      provide: KinderenTonen,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag, sleutels: HmacKindsleutels) =>
        new KinderenTonen(toets, opslag, sleutels, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag, HmacKindsleutels],
    },
    {
      provide: JeugdhulpAanvragen,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag, sleutels: HmacKindsleutels) =>
        new JeugdhulpAanvragen(
          toets,
          opslag,
          sleutels,
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          () => nuAlsTijdstip(),
          randomUUID,
        ),
      inject: [KinderenToetsen, JeugdOpslag, HmacKindsleutels],
    },
    {
      provide: EigenJeugdaanvragen,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag) =>
        new EigenJeugdaanvragen(toets, opslag, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag],
    },
  ],
})
export class JeugdModule {}
