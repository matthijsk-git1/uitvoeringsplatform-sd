import { randomUUID } from 'node:crypto';
import { Module, type OnModuleDestroy } from '@nestjs/common';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip } from '../klok.js';
import { leesProgrammaversie } from '../programmaversie.js';
import { Objectopslag } from '../objectopslag/objectopslag.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../personen/adapters/gesimuleerde-brp.js';
import { kiesGezagsbron } from '../personen/adapters/gezagsbron-keuze.js';
import { JeugdOpslag } from './adapters/database/jeugd-opslag.js';
import { VerwerkOpslag } from './adapters/database/verwerk-opslag.js';
import { JeugdwerkOpslag } from './adapters/database/jeugdwerk-opslag.js';
import { JeugdPortaalController } from './adapters/http/jeugd-portaal.controller.js';
import { JeugdWerkplekController } from './adapters/http/jeugd-werkplek.controller.js';
import { JeugdbesluitController } from './adapters/http/jeugdbesluit.controller.js';
import { JeugdverwijzingController } from './adapters/http/jeugdverwijzing.controller.js';
import { JeugddocumentenController } from './adapters/http/jeugddocumenten.controller.js';
import { IjwBerichten } from './adapters/ijw/ijw-berichten.js';
import { IjwXsd } from './adapters/ijw/xsd.js';
import { HmacKindsleutels, leesKindsleutelGeheim } from './adapters/kindsleutel.js';
import { BriefNaVerwijzing } from './application/brief-na-verwijzing.js';
import { GezagOpvragen } from './application/gezag-opvragen.js';
import { GezagsdragersVragen } from './application/gezagsdragers-vragen.js';
import { VerwijzingToetsen } from './application/verwijzing-toetsen.js';
import { VerzoekenZonderZaak } from './application/verzoeken-zonder-zaak.js';
import { Beoordelen } from './application/beoordelen.js';
import { BesluitPerPost } from './application/besluit-per-post.js';
import { BesluitVoorbereiden } from './application/besluit-voorbereiden.js';
import { DossierSluiten } from './application/dossier-sluiten.js';
import { EigenJeugdaanvragen } from './application/eigen-jeugdaanvragen.js';
import { GezagBehandelen } from './application/gezag-behandelen.js';
import { JeugdInstemmen } from './application/jeugd-instemmen.js';
import { JeugdaanvraagDoorsturen } from './application/aanvraag-doorsturen.js';
import { JeugdzaakSluiten } from './application/jeugdzaak-sluiten.js';
import { JeugdzaakeindeInzien } from './application/jeugdzaakeinde-inzien.js';
import { JeugdzaakeindeController } from './adapters/http/jeugdzaakeinde.controller.js';
import { JeugdaanvraagIntrekken } from './application/jeugdaanvraag-intrekken.js';
import { Jeugdberichten } from './application/jeugdberichten.js';
import { Jeugdbesluiten } from './application/jeugdbesluiten.js';
import { JeugddocumentenBehandelen } from './application/jeugddocumenten-consulent.js';
import { JeugddocumentenVoorDeOuder } from './application/jeugddocumenten-ouder.js';
import { JeugdhulpAanvragen } from './application/jeugdhulp-aanvragen.js';
import { Jeugdraadplegingen } from './application/jeugdraadplegingen.js';
import { JeugdstappenBekijken } from './application/jeugdstappen-bekijken.js';
import { JeugdwerkVerdelen } from './application/jeugdwerk-verdelen.js';
import { JeugdzakenBehandelen } from './application/jeugdzaken-behandelen.js';
import { KinderenToetsen } from './application/kinderen-toetsen.js';
import { JeugdaanvraagAanvullen } from './application/aanvullen.js';
import { ReactieEnUitstel } from './application/reactie-en-uitstel.js';
import { KinderenTonen } from './application/kinderen-tonen.js';
import { ToewijzingOpnieuwVersturen, ToewijzingZelfAfronden } from './application/toewijzing-volgen.js';
import { Toewijzingsberichten } from './application/toewijzingsberichten.js';
import { VerzoekenVerwerken } from './application/verzoeken-verwerken.js';
import { WoonplaatsVastleggen } from './application/woonplaats-vastleggen.js';
import { leesVerzoekeninterval, Verzoekenronde } from './verzoekenronde.js';

// De context jeugd (ADR-0042, optie 1A): koppelt de applicatielaag aan de adapters, met expliciete tokens. Zonder
// `GEZAGSBRON` en zonder `KINDSLEUTEL_GEHEIM` start de API niet (ADR-0043; JG-E2), en ook niet zonder de XSD's van iJw
// (`bash scripts/ci/ijw-xsd.sh`; ADR-0044): anders faalt pas het eerste besluit.
@Module({
  controllers: [
    JeugdPortaalController,
    JeugdWerkplekController,
    JeugdzaakeindeController,
    JeugdbesluitController,
    JeugdverwijzingController,
    JeugddocumentenController,
  ],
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
      provide: JeugdstappenBekijken,
      useFactory: (opslag: JeugdwerkOpslag) => new JeugdstappenBekijken(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: GezagBehandelen,
      useFactory: (opslag: JeugdwerkOpslag) => new GezagBehandelen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: Beoordelen,
      useFactory: (opslag: JeugdwerkOpslag) => new Beoordelen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: WoonplaatsVastleggen,
      useFactory: (opslag: JeugdwerkOpslag) => new WoonplaatsVastleggen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: DossierSluiten,
      useFactory: (opslag: JeugdwerkOpslag) => new DossierSluiten(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: BesluitVoorbereiden,
      useFactory: (opslag: JeugdwerkOpslag, berichten: Toewijzingsberichten) =>
        new BesluitVoorbereiden(opslag, berichten, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag, Toewijzingsberichten],
    },
    { provide: IjwXsd, useFactory: () => IjwXsd.laad() },
    {
      // Loopt in dit proces; Nest start en stopt haar.
      provide: Verzoekenronde,
      useFactory: (databases: GemeenteDatabases, xsd: IjwXsd) =>
        new Verzoekenronde(
          databases.gemeenten,
          new VerzoekenVerwerken(
            new VerwerkOpslag(databases),
            new IjwBerichten(xsd),
            new GesimuleerdeBrp(SYNTHETISCHE_BRP),
            () => nuAlsTijdstip(),
            randomUUID,
          ),
          leesVerzoekeninterval(process.env),
        ),
      inject: [GemeenteDatabases, IjwXsd],
    },
    {
      provide: Toewijzingsberichten,
      useFactory: (xsd: IjwXsd) =>
        new Toewijzingsberichten(new GesimuleerdeBrp(SYNTHETISCHE_BRP), new IjwBerichten(xsd), randomUUID),
      inject: [IjwXsd],
    },
    {
      provide: ToewijzingOpnieuwVersturen,
      useFactory: (opslag: JeugdwerkOpslag, berichten: Toewijzingsberichten) =>
        new ToewijzingOpnieuwVersturen(opslag, berichten, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag, Toewijzingsberichten],
    },
    {
      provide: ToewijzingZelfAfronden,
      useFactory: (opslag: JeugdwerkOpslag) => new ToewijzingZelfAfronden(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: Jeugdbesluiten,
      useFactory: (
        opslag: JeugdwerkOpslag,
        toets: KinderenToetsen,
        gezag: GezagsdragersVragen,
        berichten: Toewijzingsberichten,
      ) =>
        new Jeugdbesluiten(
          opslag,
          toets,
          gezag,
          berichten,
          () => nuAlsTijdstip(),
          randomUUID,
          leesProgrammaversie(process.env),
        ),
      inject: [JeugdwerkOpslag, KinderenToetsen, GezagsdragersVragen, Toewijzingsberichten],
    },
    {
      provide: GezagsdragersVragen,
      useFactory: (databases: GemeenteDatabases, opslag: JeugdwerkOpslag) =>
        new GezagsdragersVragen(
          kiesGezagsbron(process.env, databases),
          new GesimuleerdeBrp(SYNTHETISCHE_BRP),
          opslag,
          randomUUID,
        ),
      inject: [GemeenteDatabases, JeugdwerkOpslag],
    },
    {
      provide: GezagOpvragen,
      useFactory: (opslag: JeugdwerkOpslag, gezag: GezagsdragersVragen) =>
        new GezagOpvragen(opslag, gezag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag, GezagsdragersVragen],
    },
    {
      provide: BriefNaVerwijzing,
      useFactory: (opslag: JeugdwerkOpslag, gezag: GezagsdragersVragen) =>
        new BriefNaVerwijzing(opslag, gezag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag, GezagsdragersVragen],
    },
    {
      provide: VerwijzingToetsen,
      useFactory: (opslag: JeugdwerkOpslag) => new VerwijzingToetsen(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: VerzoekenZonderZaak,
      useFactory: (opslag: JeugdwerkOpslag) => new VerzoekenZonderZaak(opslag, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag],
    },
    {
      provide: BesluitPerPost,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen, berichten: Toewijzingsberichten) =>
        new BesluitPerPost(opslag, toets, berichten, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag, KinderenToetsen, Toewijzingsberichten],
    },
    {
      provide: JeugdaanvraagIntrekken,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen) =>
        new JeugdaanvraagIntrekken(opslag, toets, () => nuAlsTijdstip(), randomUUID),
      inject: [JeugdwerkOpslag, KinderenToetsen],
    },
    {
      provide: JeugdaanvraagDoorsturen,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen) =>
        new JeugdaanvraagDoorsturen(opslag, toets, () => nuAlsTijdstip(), randomUUID),
      inject: [JeugdwerkOpslag, KinderenToetsen],
    },
    {
      provide: JeugdzaakSluiten,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen) =>
        new JeugdzaakSluiten(opslag, toets, () => nuAlsTijdstip(), randomUUID),
      inject: [JeugdwerkOpslag, KinderenToetsen],
    },
    {
      provide: JeugdzaakeindeInzien,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen) =>
        new JeugdzaakeindeInzien(opslag, toets, () => nuAlsTijdstip()),
      inject: [JeugdwerkOpslag, KinderenToetsen],
    },
    {
      provide: JeugdaanvraagAanvullen,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen) =>
        new JeugdaanvraagAanvullen(opslag, toets, () => nuAlsTijdstip(), randomUUID),
      inject: [JeugdwerkOpslag, KinderenToetsen],
    },
    {
      provide: ReactieEnUitstel,
      useFactory: (opslag: JeugdwerkOpslag, toets: KinderenToetsen) =>
        new ReactieEnUitstel(opslag, toets, () => nuAlsTijdstip(), randomUUID),
      inject: [JeugdwerkOpslag, KinderenToetsen],
    },
    {
      provide: Jeugdberichten,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag) =>
        new Jeugdberichten(toets, opslag, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag],
    },
    {
      provide: Jeugdraadplegingen,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag) =>
        new Jeugdraadplegingen(toets, opslag, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag],
    },
    {
      provide: JeugddocumentenBehandelen,
      useFactory: (opslag: JeugdwerkOpslag, inhoud: Objectopslag) =>
        new JeugddocumentenBehandelen(
          opslag,
          inhoud,
          () => nuAlsTijdstip(),
          () => `JD-${randomUUID()}`,
        ),
      inject: [JeugdwerkOpslag, Objectopslag],
    },
    {
      provide: JeugddocumentenVoorDeOuder,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag, inhoud: Objectopslag) =>
        new JeugddocumentenVoorDeOuder(toets, opslag, inhoud, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag, Objectopslag],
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
      provide: JeugdInstemmen,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag) =>
        new JeugdInstemmen(toets, opslag, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag],
    },
    {
      provide: EigenJeugdaanvragen,
      useFactory: (toets: KinderenToetsen, opslag: JeugdOpslag) =>
        new EigenJeugdaanvragen(toets, opslag, () => nuAlsTijdstip()),
      inject: [KinderenToetsen, JeugdOpslag],
    },
  ],
  // Voor de lijst met berichten van alle domeinen (ADR-0031, aanvulling 2026-12-22) en die van "Wie zag mijn gegevens" (ADR-0036, aanvulling 2026-12-30).
  exports: [Jeugdberichten, Jeugdraadplegingen],
})
export class JeugdModule implements OnModuleDestroy {
  constructor(
    private readonly xsd: IjwXsd,
    private readonly verzoekenronde: Verzoekenronde,
  ) {}

  /** De validators houden geheugen buiten de garbage collector vast (libxml2-wasm). Eerst is de lopende ronde klaar: die leest er berichten mee. */
  async onModuleDestroy(): Promise<void> {
    await this.verzoekenronde.onModuleDestroy();
    this.xsd.sluit();
  }
}
