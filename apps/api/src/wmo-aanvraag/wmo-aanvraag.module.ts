import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { AanvraagController } from './adapters/http/aanvraag.controller.js';
import { AanvraagRegistreren } from './application/aanvraag-registreren.js';
import { AanvraagDoen } from './application/aanvragen.js';

// De context wmo-aanvraag (ADR-0037, optie 1A): koppelt de applicatielaag aan de adapters, met expliciete tokens.
// De melding komt via de poort van wmo-melding; alleen de adapters van deze module gebruiken die.
@Module({
  controllers: [AanvraagController],
  providers: [
    {
      provide: AanvraagDoen,
      useFactory: (databases: GemeenteDatabases) =>
        new AanvraagDoen(
          new PortaalOpslag(databases),
          new AanvraagOpslag(databases),
          () => nuAlsTijdstip(),
          randomUUID,
        ),
      inject: [GemeenteDatabases],
    },
    {
      provide: AanvraagRegistreren,
      useFactory: (databases: GemeenteDatabases) =>
        new AanvraagRegistreren(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
  ],
})
export class WmoAanvraagModule {}
