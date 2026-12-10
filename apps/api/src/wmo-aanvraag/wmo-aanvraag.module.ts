import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { AanvraagController } from './adapters/http/aanvraag.controller.js';
import { BeschikkingController, BesluitenController } from './adapters/http/beschikking.controller.js';
import { AanvraagRegistreren } from './application/aanvraag-registreren.js';
import { AanvraagDoen } from './application/aanvragen.js';
import { BeschikkingVoorbereiden } from './application/beschikking-voorbereiden.js';
import { Besluiten } from './application/besluiten.js';
import { EigenAanvraagInzien } from './application/eigen-aanvraag.js';
import { BeschikkingVaststellen } from './application/vaststellen.js';

// De context wmo-aanvraag (ADR-0037, optie 1A): koppelt de applicatielaag aan de adapters, met expliciete tokens.
// De melding komt via de poort van wmo-melding; alleen de adapters van deze module gebruiken die.
@Module({
  controllers: [AanvraagController, BeschikkingController, BesluitenController],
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
      provide: EigenAanvraagInzien,
      useFactory: (databases: GemeenteDatabases) =>
        new EigenAanvraagInzien(new PortaalOpslag(databases), new AanvraagOpslag(databases)),
      inject: [GemeenteDatabases],
    },
    {
      provide: AanvraagRegistreren,
      useFactory: (databases: GemeenteDatabases) =>
        new AanvraagRegistreren(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: BeschikkingVoorbereiden,
      useFactory: (databases: GemeenteDatabases) =>
        new BeschikkingVoorbereiden(new AanvraagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: Besluiten,
      useFactory: (databases: GemeenteDatabases) => new Besluiten(new AanvraagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: BeschikkingVaststellen,
      useFactory: (databases: GemeenteDatabases) =>
        new BeschikkingVaststellen(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
  ],
})
export class WmoAanvraagModule {}
