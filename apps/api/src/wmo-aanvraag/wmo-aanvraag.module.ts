import { randomUUID } from 'node:crypto';
import { Module, type OnModuleDestroy } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { leesProgrammaversie } from '../programmaversie.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../personen/adapters/gesimuleerde-brp.js';
import { PortaalOpslag } from '../wmo-melding/adapters/database/portaal-opslag.js';
import { AanvraagOpslag } from './adapters/database/aanvraag-opslag.js';
import { AanvraagController } from './adapters/http/aanvraag.controller.js';
import {
  BeschikkingController,
  BesluitenController,
  ToewijzingController,
} from './adapters/http/beschikking.controller.js';
import { ZaakeindeController } from './adapters/http/zaakeinde.controller.js';
import { IwmoBerichten } from './adapters/iwmo/iwmo-berichten.js';
import { IwmoXsd } from './adapters/iwmo/xsd.js';
import { AanvraagAanvullen } from './application/aanvullen.js';
import { AanvraagIntrekken } from './application/aanvraag-intrekken.js';
import { AanvraagRegistreren } from './application/aanvraag-registreren.js';
import { AanvraagDoen } from './application/aanvragen.js';
import { AlsnogInstemmen } from './application/alsnog-instemmen.js';
import { BeschikkingPerPost } from './application/beschikking-per-post.js';
import { BeschikkingVoorbereiden } from './application/beschikking-voorbereiden.js';
import { Besluiten } from './application/besluiten.js';
import { EigenAanvraagInzien } from './application/eigen-aanvraag.js';
import { ToewijzingOpnieuwVersturen } from './application/opnieuw-versturen.js';
import { ReactieEnUitstel } from './application/reactie-en-uitstel.js';
import { ToewijzingBijBekendmaken } from './application/toewijzing-bij-bekendmaken.js';
import { BeschikkingVaststellen } from './application/vaststellen.js';
import { ZaakDoorsturen } from './application/zaak-doorsturen.js';
import { ZaakSluiten } from './application/zaak-sluiten.js';
import { ZaakeindeInzien } from './application/zaakeinde-inzien.js';

// De context wmo-aanvraag (ADR-0037, optie 1A): koppelt de applicatielaag aan de adapters, met expliciete tokens.
// De melding komt via de poort van wmo-melding; alleen de adapters van deze module gebruiken die.
// De XSD's van iWmo 3.2 worden bij de start gelezen (ADR-0039): ontbreken ze of klopt een checksum niet, dan start de
// API niet, met de aanwijzing `bash scripts/ci/iwmo-xsd.sh`. Zo faalt niet pas het eerste bekendmaken (R-031).
@Module({
  controllers: [
    AanvraagController,
    BeschikkingController,
    BesluitenController,
    ToewijzingController,
    ZaakeindeController,
  ],
  providers: [
    { provide: IwmoXsd, useFactory: () => IwmoXsd.laad() },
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
        new EigenAanvraagInzien(new PortaalOpslag(databases), new AanvraagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: AlsnogInstemmen,
      useFactory: (databases: GemeenteDatabases) =>
        new AlsnogInstemmen(new PortaalOpslag(databases), new AanvraagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: AanvraagRegistreren,
      useFactory: (databases: GemeenteDatabases) =>
        new AanvraagRegistreren(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: AanvraagIntrekken,
      useFactory: (databases: GemeenteDatabases) =>
        new AanvraagIntrekken(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: ZaakDoorsturen,
      useFactory: (databases: GemeenteDatabases) =>
        new ZaakDoorsturen(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: ZaakSluiten,
      useFactory: (databases: GemeenteDatabases) =>
        new ZaakSluiten(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: ZaakeindeInzien,
      useFactory: (databases: GemeenteDatabases) =>
        new ZaakeindeInzien(new AanvraagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: AanvraagAanvullen,
      useFactory: (databases: GemeenteDatabases) =>
        new AanvraagAanvullen(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: ReactieEnUitstel,
      useFactory: (databases: GemeenteDatabases) =>
        new ReactieEnUitstel(new AanvraagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: BeschikkingVoorbereiden,
      useFactory: (databases: GemeenteDatabases, xsd: IwmoXsd) =>
        new BeschikkingVoorbereiden(
          new AanvraagOpslag(databases),
          () => nuAlsTijdstip(),
          new ToewijzingBijBekendmaken(randomUUID, new GesimuleerdeBrp(SYNTHETISCHE_BRP), new IwmoBerichten(xsd)),
        ),
      inject: [GemeenteDatabases, IwmoXsd],
    },
    {
      provide: Besluiten,
      useFactory: (databases: GemeenteDatabases) => new Besluiten(new AanvraagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: BeschikkingVaststellen,
      // De BRP is de gesimuleerde (ADR-0025, optie 2A), dezelfde vaste set als in wmo-melding.
      useFactory: (databases: GemeenteDatabases, xsd: IwmoXsd) =>
        new BeschikkingVaststellen(
          new AanvraagOpslag(databases),
          () => nuAlsTijdstip(),
          randomUUID,
          leesProgrammaversie(process.env),
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          new IwmoBerichten(xsd),
        ),
      inject: [GemeenteDatabases, IwmoXsd],
    },
    {
      provide: BeschikkingPerPost,
      useFactory: (databases: GemeenteDatabases, xsd: IwmoXsd) =>
        new BeschikkingPerPost(
          new AanvraagOpslag(databases),
          () => nuAlsTijdstip(),
          randomUUID,
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          new IwmoBerichten(xsd),
        ),
      inject: [GemeenteDatabases, IwmoXsd],
    },
    {
      provide: ToewijzingOpnieuwVersturen,
      useFactory: (databases: GemeenteDatabases, xsd: IwmoXsd) =>
        new ToewijzingOpnieuwVersturen(
          new AanvraagOpslag(databases),
          () => nuAlsTijdstip(),
          randomUUID,
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          new IwmoBerichten(xsd),
        ),
      inject: [GemeenteDatabases, IwmoXsd],
    },
  ],
})
export class WmoAanvraagModule implements OnModuleDestroy {
  constructor(private readonly xsd: IwmoXsd) {}

  /** De validators houden geheugen buiten de garbage collector vast (libxml2-wasm). */
  onModuleDestroy(): void {
    this.xsd.sluit();
  }
}
