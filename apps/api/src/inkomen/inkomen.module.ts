import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { leesInkomenConfiguratie } from '../gemeente/configuratie.js';
import {
  databasesVanDeApi,
  type GemeenteDatabases,
  VERBINDINGEN_VOOR_INKOMEN,
} from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { leesProgrammaversie } from '../programmaversie.js';
import { leesInkomensopslagConfiguratie } from '../objectopslag/configuratie.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../personen/adapters/gesimuleerde-brp.js';
import { InkomensInhoudsopslag } from './adapters/inkomens-inhoudsopslag.js';
import { InkomensOpslag } from './adapters/database/inkomens-opslag.js';
import { InkomenswerkOpslag } from './adapters/database/inkomenswerk-opslag.js';
import { InkomenBetaalstopController } from './adapters/http/inkomen-betaalstop.controller.js';
import { InkomenBetalingenController } from './adapters/http/inkomen-betalingen.controller.js';
import { InkomenVernietigingController } from './adapters/http/inkomen-vernietiging.controller.js';
import { InkomenPortaalController } from './adapters/http/inkomen-portaal.controller.js';
import { InkomenPapierController } from './adapters/http/inkomen-papier.controller.js';
import { InkomenWerkplekController } from './adapters/http/inkomen-werkplek.controller.js';
import { InkomensdocumentToevoegen } from './application/inkomensdocument-toevoegen.js';
import { BijstandAanvullen } from './application/bijstand-aanvullen.js';
import { BijstandAanvragen } from './application/bijstand-aanvragen.js';
import { BijstandBehandelen } from './application/bijstand-behandelen.js';
import { BijstandBeoordelen } from './application/bijstand-beoordelen.js';
import { BijstandBerekenen } from './application/bijstand-berekenen.js';
import { BetalenHervatten } from './application/betalen-hervatten.js';
import { BijstandBetalen } from './application/bijstand-betalen.js';
import { BijstandVervolgen } from './application/bijstand-vervolgen.js';
import { InkomensdossierSluiten } from './application/dossier-sluiten.js';
import { InkomensVernietigingslijst } from './application/vernietigingslijst.js';
import { PapierenAanvraagAannemen } from './application/papieren-aanvraag-aannemen.js';
import { StukNaBesluitToevoegen } from './application/stuk-na-besluit-toevoegen.js';
import { VervolgbesluitVoorbereiden } from './application/vervolgbesluit-voorbereiden.js';
import { RekeningnummerWijzigen } from './application/rekeningnummer-wijzigen.js';
import { PartnertoestemmingGeven } from './application/partnertoestemming-geven.js';
import { BijstandInstemmen } from './application/bijstand-instemmen.js';
import { BijstandsbesluitVersturen } from './application/bijstandsbesluit-versturen.js';
import { Bijstandsbesluiten } from './application/bijstandsbesluiten.js';
import { BijstandsbesluitVoorbereiden } from './application/bijstandsbesluit-voorbereiden.js';
import { EigenBijstandsaanvragen } from './application/eigen-bijstandsaanvragen.js';
import { Inkomensberichten } from './application/inkomensberichten.js';
import { Inkomensraadplegingen } from './application/inkomensraadplegingen.js';
import { InkomensstappenBekijken } from './application/inkomensstappen-bekijken.js';
import { InkomenswerkVerdelen } from './application/inkomenswerk-verdelen.js';

/** De verbindingen als inkomen_<gemeente> (migratie 0086); alleen voor de code van Inkomen (ADR-0050, optie 1B). */
export const INKOMEN_DATABASES = Symbol('INKOMEN_DATABASES');

// De context inkomen (ADR-0042, ADR-0050): koppelt de applicatielaag aan de adapters, met expliciete tokens. Zonder de wachtwoorden van de rol
// inkomen_<gemeente>, in de database en in de objectopslag, start de API niet.
@Module({
  controllers: [
    InkomenPortaalController,
    InkomenWerkplekController,
    InkomenPapierController,
    InkomenBetalingenController,
    InkomenBetaalstopController,
    InkomenVernietigingController,
  ],
  providers: [
    {
      provide: INKOMEN_DATABASES,
      useFactory: () => databasesVanDeApi(leesInkomenConfiguratie(process.env), process.env, VERBINDINGEN_VOOR_INKOMEN),
    },
    {
      provide: InkomensOpslag,
      useFactory: (databases: GemeenteDatabases) => new InkomensOpslag(databases),
      inject: [INKOMEN_DATABASES],
    },
    {
      provide: BijstandAanvragen,
      useFactory: (opslag: InkomensOpslag) =>
        new BijstandAanvragen(opslag, new GesimuleerdeBrp(SYNTHETISCHE_BRP), () => nuAlsTijdstip(), randomUUID),
      inject: [InkomensOpslag],
    },
    {
      provide: PapierenAanvraagAannemen,
      useFactory: (opslag: InkomensOpslag, inhoud: InkomensInhoudsopslag) =>
        new PapierenAanvraagAannemen(
          opslag,
          inhoud,
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          () => nuAlsTijdstip(),
          randomUUID,
        ),
      inject: [InkomensOpslag, InkomensInhoudsopslag],
    },
    {
      provide: InkomensInhoudsopslag,
      useFactory: () =>
        new InkomensInhoudsopslag(
          leesInkomensopslagConfiguratie(
            process.env,
            leesInkomenConfiguratie(process.env).gemeenten.map((g) => g.gemeente),
          ),
        ),
    },
    {
      provide: InkomensdocumentToevoegen,
      useFactory: (opslag: InkomensOpslag, inhoud: InkomensInhoudsopslag) =>
        new InkomensdocumentToevoegen(opslag, inhoud, () => nuAlsTijdstip(), randomUUID),
      inject: [InkomensOpslag, InkomensInhoudsopslag],
    },
    {
      provide: EigenBijstandsaanvragen,
      useFactory: (opslag: InkomensOpslag) => new EigenBijstandsaanvragen(opslag, () => nuAlsTijdstip()),
      inject: [InkomensOpslag],
    },
    {
      provide: BijstandInstemmen,
      useFactory: (opslag: InkomensOpslag) => new BijstandInstemmen(opslag, () => nuAlsTijdstip()),
      inject: [InkomensOpslag],
    },
    {
      provide: PartnertoestemmingGeven,
      useFactory: (opslag: InkomensOpslag) => new PartnertoestemmingGeven(opslag, () => nuAlsTijdstip()),
      inject: [InkomensOpslag],
    },
    {
      provide: Inkomensraadplegingen,
      useFactory: (opslag: InkomensOpslag) => new Inkomensraadplegingen(opslag),
      inject: [InkomensOpslag],
    },
    {
      provide: Inkomensberichten,
      useFactory: (opslag: InkomensOpslag) => new Inkomensberichten(opslag),
      inject: [InkomensOpslag],
    },
    {
      provide: InkomenswerkOpslag,
      useFactory: (databases: GemeenteDatabases) => new InkomenswerkOpslag(databases),
      inject: [INKOMEN_DATABASES],
    },
    {
      provide: InkomensstappenBekijken,
      useFactory: (opslag: InkomenswerkOpslag) => new InkomensstappenBekijken(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: InkomenswerkVerdelen,
      useFactory: (opslag: InkomenswerkOpslag) => new InkomenswerkVerdelen(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandAanvullen,
      useFactory: (opslag: InkomenswerkOpslag) => new BijstandAanvullen(opslag, () => nuAlsTijdstip(), randomUUID),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandBeoordelen,
      useFactory: (opslag: InkomenswerkOpslag) => new BijstandBeoordelen(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandBerekenen,
      useFactory: (opslag: InkomenswerkOpslag) => new BijstandBerekenen(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BetalenHervatten,
      useFactory: (opslag: InkomenswerkOpslag) => new BetalenHervatten(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandBetalen,
      useFactory: (opslag: InkomenswerkOpslag) => new BijstandBetalen(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: InkomensdossierSluiten,
      useFactory: (opslag: InkomenswerkOpslag) => new InkomensdossierSluiten(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: InkomensVernietigingslijst,
      useFactory: (opslag: InkomenswerkOpslag) => new InkomensVernietigingslijst(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandVervolgen,
      useFactory: (opslag: InkomenswerkOpslag) => new BijstandVervolgen(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: StukNaBesluitToevoegen,
      useFactory: (opslag: InkomenswerkOpslag, inhoud: InkomensInhoudsopslag) =>
        new StukNaBesluitToevoegen(opslag, inhoud, () => nuAlsTijdstip(), randomUUID),
      inject: [InkomenswerkOpslag, InkomensInhoudsopslag],
    },
    {
      provide: VervolgbesluitVoorbereiden,
      useFactory: (opslag: InkomenswerkOpslag) => new VervolgbesluitVoorbereiden(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: RekeningnummerWijzigen,
      useFactory: (opslag: InkomenswerkOpslag) => new RekeningnummerWijzigen(opslag, () => nuAlsTijdstip(), randomUUID),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandsbesluitVoorbereiden,
      useFactory: (opslag: InkomenswerkOpslag) => new BijstandsbesluitVoorbereiden(opslag, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: BijstandsbesluitVersturen,
      useFactory: (opslag: InkomenswerkOpslag) =>
        new BijstandsbesluitVersturen(opslag, () => nuAlsTijdstip(), randomUUID),
      inject: [InkomenswerkOpslag],
    },
    {
      provide: Bijstandsbesluiten,
      useFactory: (opslag: InkomenswerkOpslag, inhoud: InkomensInhoudsopslag) =>
        new Bijstandsbesluiten(opslag, inhoud, () => nuAlsTijdstip(), leesProgrammaversie(process.env), randomUUID),
      inject: [InkomenswerkOpslag, InkomensInhoudsopslag],
    },
    {
      provide: BijstandBehandelen,
      useFactory: (opslag: InkomenswerkOpslag, inhoud: InkomensInhoudsopslag) =>
        new BijstandBehandelen(opslag, inhoud, () => nuAlsTijdstip()),
      inject: [InkomenswerkOpslag, InkomensInhoudsopslag],
    },
  ],
  exports: [Inkomensberichten, Inkomensraadplegingen],
})
export class InkomenModule {}
