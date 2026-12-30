import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ArchiefModule } from '../archief/archief.module.js';
import { BewaringAfleiden } from '../archief/application/bewaring-afleiden.js';
import { Audittrail } from '../audit/audittrail.js';
import { GemeenteDatabases } from '../gemeente/gemeente-databases.js';
import { nuAlsTijdstip, vandaagInNederland } from '../klok.js';
import { GesimuleerdeBrp, SYNTHETISCHE_BRP } from '../personen/adapters/gesimuleerde-brp.js';
import { Objectopslag } from '../objectopslag/objectopslag.js';
import { AfwezigheidOpslag } from './adapters/database/afwezigheid-opslag.js';
import { DocumentOpslag } from './adapters/database/document-opslag.js';
import { MeldingOpslag } from './adapters/database/melding-opslag.js';
import { PortaalOpslag } from './adapters/database/portaal-opslag.js';
import { MijnTeamsOpslag, TeamOpslag } from './adapters/database/team-opslag.js';
import { StappenOpslag } from './adapters/database/stappen-opslag.js';
import { VerdeelOpslag } from './adapters/database/verdeel-opslag.js';
import { VerslagOpslag } from './adapters/database/verslag-opslag.js';
import { TaakOpslag } from './adapters/database/taak-opslag.js';
import { ZaakOpslag } from './adapters/database/zaak-opslag.js';
import { AfwezigheidController } from './adapters/http/afwezigheid.controller.js';
import { ContactmomentController } from './adapters/http/contactmoment.controller.js';
import { DocumentenController } from './adapters/http/documenten.controller.js';
import { MijnTeamsController } from './adapters/http/mijn-teams.controller.js';
import { StappenController } from './adapters/http/stappen.controller.js';
import { TakenController } from './adapters/http/taken.controller.js';
import { PortaalController } from './adapters/http/portaal.controller.js';
import { VerslagController } from './adapters/http/verslag.controller.js';
import { VersieVerschillenController } from './adapters/http/versie-verschillen.controller.js';
import { WerkvoorraadController } from './adapters/http/werkvoorraad.controller.js';
import { AfwezigheidBijhouden } from './application/afwezigheid-bijhouden.js';
import { DocumentenBekijken, DocumentToevoegen, DocumentVrijgeven } from './application/documenten-consulent.js';
import { DocumentenVoorDeInwoner } from './application/documenten-inwoner.js';
import { PersoonlijkPlanIndienen } from './application/persoonlijk-plan.js';
import { Berichten } from './application/berichten.js';
import { BerichtOpslag } from './adapters/database/bericht-opslag.js';
import { WmoRaadplegingen } from './application/wmo-raadplegingen.js';
import { RaadplegingenOpslag } from './adapters/database/raadplegingen-opslag.js';
import { EigenGegevensInzien } from './application/eigen-gegevens-inzien.js';
import { EigenMeldingenBekijken, EigenZaakInzien } from './application/eigen-zaak-inzien.js';
import { ContactmomentRegistreren, ContactmomentVastleggen } from './application/contactmoment.js';
import { MeldingIndienen } from './application/melding-indienen.js';
import { MijnTeamsBekijken } from './application/mijn-teams-bekijken.js';
import { MeldingInzien } from './application/melding-inzien.js';
import { MeldingOppakken } from './application/melding-oppakken.js';
import { MeldingAanAnderTeam } from './application/melding-aan-ander-team.js';
import { MeldingHerverdelen } from './application/melding-herverdelen.js';
import { MeldingVerdelen } from './application/melding-verdelen.js';
import { WerkOverdragen } from './application/werk-overdragen.js';
import { PersoonKoppelen } from './application/persoon-koppelen.js';
import { StappenBekijken } from './application/stappen-bekijken.js';
import { TeamwerkvoorraadBekijken } from './application/teamwerkvoorraad-bekijken.js';
import { CorrectieNietOvernemen, CorrectieVerwerken } from './application/correctie-afhandelen.js';
import { CorrectieInzien, CorrectieVragen } from './application/correctie-vragen.js';
import { EigenVerslagInzien } from './application/eigen-verslag-inzien.js';
import { ConceptBijwerken, ConceptInzien } from './application/verslag-opstellen.js';
import { VersieVerschillenInzien } from './application/versie-verschillen.js';
import { VerslagReageren } from './application/verslag-reageren.js';
import { VerslagVerstrekken } from './application/verslag-verstrekken.js';
import { DubbelePersoonBeoordelen } from './application/dubbele-persoon-beoordelen.js';
import { OverdrachtAfhandelen } from './application/overdracht-afhandelen.js';
import { Bewaringlezer } from './application/bewaring.js';
import { TakenBekijken } from './application/taken-bekijken.js';
import { AfgerondBekijken } from './application/afgerond-bekijken.js';
import { WerkvoorraadBekijken } from './application/werkvoorraad-bekijken.js';
import { OnverdeeldVerdelen } from './application/onverdeeld-verdelen.js';
import { Verdeelronde } from './verdeelronde.js';
import { verdeelNaOntvangst } from './verdelen-na-ontvangst.js';

// Koppelt de applicatielaag aan de adapters, met expliciete tokens (geen injectie op type).
// De bewaring (R-034) komt uit de module archief, via de poort `Bewaringlezer` (ADR-0040, optie 4A): alleen deze
// samenstelling kent archief; de applicatielaag en de controllers kennen de poort.
@Module({
  imports: [ArchiefModule],
  controllers: [
    WerkvoorraadController,
    PortaalController,
    VerslagController,
    VersieVerschillenController,
    DocumentenController,
    ContactmomentController,
    MijnTeamsController,
    AfwezigheidController,
    TakenController,
    StappenController,
  ],
  providers: [
    {
      provide: Bewaringlezer,
      useFactory: (afleiden: BewaringAfleiden): Bewaringlezer => ({
        vanMelding: (gemeente, melding, peildatum) =>
          afleiden.vanMelding(gemeente, melding, peildatum ?? vandaagInNederland()),
      }),
      inject: [BewaringAfleiden],
    },
    {
      provide: DocumentToevoegen,
      useFactory: (databases: GemeenteDatabases, objectopslag: Objectopslag) =>
        new DocumentToevoegen(new DocumentOpslag(databases), objectopslag, () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases, Objectopslag],
    },
    {
      provide: DocumentenBekijken,
      useFactory: (databases: GemeenteDatabases, objectopslag: Objectopslag) =>
        new DocumentenBekijken(new DocumentOpslag(databases), objectopslag, () => vandaagInNederland()),
      inject: [GemeenteDatabases, Objectopslag],
    },
    {
      provide: Berichten,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases) =>
        new Berichten(portaal, new BerichtOpslag(databases), () => nuAlsTijdstip()),
      inject: [PortaalOpslag, GemeenteDatabases],
    },
    {
      provide: WmoRaadplegingen,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases) =>
        new WmoRaadplegingen(portaal, new RaadplegingenOpslag(databases)),
      inject: [PortaalOpslag, GemeenteDatabases],
    },
    {
      provide: PersoonlijkPlanIndienen,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases, objectopslag: Objectopslag) =>
        new PersoonlijkPlanIndienen(
          portaal,
          new DocumentOpslag(databases),
          objectopslag,
          () => nuAlsTijdstip(),
          randomUUID,
        ),
      inject: [PortaalOpslag, GemeenteDatabases, Objectopslag],
    },
    {
      provide: DocumentenVoorDeInwoner,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases, objectopslag: Objectopslag) =>
        new DocumentenVoorDeInwoner(portaal, new DocumentOpslag(databases), objectopslag),
      inject: [PortaalOpslag, GemeenteDatabases, Objectopslag],
    },
    {
      provide: DocumentVrijgeven,
      useFactory: (databases: GemeenteDatabases) =>
        new DocumentVrijgeven(new DocumentOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: MeldingOpslag,
      useFactory: (databases: GemeenteDatabases) => new MeldingOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: TeamOpslag,
      useFactory: (databases: GemeenteDatabases) => new TeamOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: Audittrail,
      useFactory: (databases: GemeenteDatabases) => new Audittrail(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: WerkvoorraadBekijken,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) =>
        new WerkvoorraadBekijken(opslag, audit, () => vandaagInNederland()),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: AfgerondBekijken,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) =>
        new AfgerondBekijken(opslag, audit, () => vandaagInNederland()),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: OverdrachtAfhandelen,
      useFactory: (databases: GemeenteDatabases) =>
        new OverdrachtAfhandelen(new TaakOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: DubbelePersoonBeoordelen,
      useFactory: (databases: GemeenteDatabases) =>
        new DubbelePersoonBeoordelen(new TaakOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: TakenBekijken,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) => new TakenBekijken(opslag, audit),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: TeamwerkvoorraadBekijken,
      useFactory: (teams: TeamOpslag, opslag: MeldingOpslag, audit: Audittrail) =>
        new TeamwerkvoorraadBekijken(
          teams,
          opslag,
          audit,
          () => vandaagInNederland(),
          opslag,
          () => nuAlsTijdstip(),
        ),
      inject: [TeamOpslag, MeldingOpslag, Audittrail],
    },
    {
      provide: StappenBekijken,
      useFactory: (databases: GemeenteDatabases, teams: TeamOpslag, opslag: MeldingOpslag, audit: Audittrail) =>
        new StappenBekijken(teams, new StappenOpslag(databases, opslag), audit, () => vandaagInNederland()),
      inject: [GemeenteDatabases, TeamOpslag, MeldingOpslag, Audittrail],
    },
    {
      provide: MijnTeamsBekijken,
      useFactory: (databases: GemeenteDatabases) =>
        new MijnTeamsBekijken(new MijnTeamsOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: MeldingInzien,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) =>
        new MeldingInzien(opslag, audit, () => vandaagInNederland(), opslag),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: MeldingOppakken,
      useFactory: (opslag: MeldingOpslag, audit: Audittrail) => new MeldingOppakken(opslag, opslag, audit),
      inject: [MeldingOpslag, Audittrail],
    },
    {
      provide: ZaakOpslag,
      useFactory: (databases: GemeenteDatabases) => new ZaakOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      provide: PortaalOpslag,
      useFactory: (databases: GemeenteDatabases) => new PortaalOpslag(databases),
      inject: [GemeenteDatabases],
    },
    {
      // Gesimuleerde BRP met synthetische personen (ADR-0025, 2A); één voor koppelen en de eigen gegevens.
      provide: GesimuleerdeBrp,
      useFactory: () => new GesimuleerdeBrp(SYNTHETISCHE_BRP),
    },
    {
      provide: PersoonKoppelen,
      useFactory: (brp: GesimuleerdeBrp) => new PersoonKoppelen(brp, randomUUID),
      inject: [GesimuleerdeBrp],
    },
    {
      provide: MeldingVerdelen,
      useFactory: (databases: GemeenteDatabases) =>
        new MeldingVerdelen(new VerdeelOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      // De ronde langs onverdeelde meldingen loopt in dit proces; Nest start en stopt haar (ADR-0027, aanvulling 2026-12-25).
      provide: Verdeelronde,
      useFactory: (databases: GemeenteDatabases, verdelen: MeldingVerdelen) =>
        new Verdeelronde(
          databases.gemeenten,
          new OnverdeeldVerdelen(new VerdeelOpslag(databases), verdelen, () => nuAlsTijdstip()),
        ),
      inject: [GemeenteDatabases, MeldingVerdelen],
    },
    {
      provide: ConceptInzien,
      useFactory: (databases: GemeenteDatabases) =>
        new ConceptInzien(new VerslagOpslag(databases), () => vandaagInNederland()),
      inject: [GemeenteDatabases],
    },
    {
      provide: VersieVerschillenInzien,
      useFactory: (databases: GemeenteDatabases) => new VersieVerschillenInzien(new VerslagOpslag(databases)),
      inject: [GemeenteDatabases],
    },
    {
      provide: ConceptBijwerken,
      useFactory: (databases: GemeenteDatabases) =>
        new ConceptBijwerken(new VerslagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [GemeenteDatabases],
    },
    {
      provide: VerslagVerstrekken,
      useFactory: (databases: GemeenteDatabases) =>
        new VerslagVerstrekken(new VerslagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: VerslagReageren,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases) =>
        new VerslagReageren(portaal, new VerslagOpslag(databases), () => nuAlsTijdstip()),
      inject: [PortaalOpslag, GemeenteDatabases],
    },
    {
      provide: CorrectieVerwerken,
      useFactory: (databases: GemeenteDatabases) =>
        new CorrectieVerwerken(new VerslagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: CorrectieNietOvernemen,
      useFactory: (databases: GemeenteDatabases) =>
        new CorrectieNietOvernemen(new VerslagOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: CorrectieVragen,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases) =>
        new CorrectieVragen(portaal, new VerslagOpslag(databases), () => nuAlsTijdstip(), randomUUID),
      inject: [PortaalOpslag, GemeenteDatabases],
    },
    {
      provide: CorrectieInzien,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases) =>
        new CorrectieInzien(portaal, new VerslagOpslag(databases)),
      inject: [PortaalOpslag, GemeenteDatabases],
    },
    {
      provide: EigenVerslagInzien,
      useFactory: (portaal: PortaalOpslag, databases: GemeenteDatabases, audit: Audittrail) =>
        new EigenVerslagInzien(portaal, new VerslagOpslag(databases), audit),
      inject: [PortaalOpslag, GemeenteDatabases, Audittrail],
    },
    {
      provide: MeldingHerverdelen,
      useFactory: (databases: GemeenteDatabases) =>
        new MeldingHerverdelen(new VerdeelOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: MeldingAanAnderTeam,
      useFactory: (databases: GemeenteDatabases) =>
        new MeldingAanAnderTeam(new VerdeelOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: WerkOverdragen,
      useFactory: (databases: GemeenteDatabases) =>
        new WerkOverdragen(new VerdeelOpslag(databases), () => nuAlsTijdstip()),
      inject: [GemeenteDatabases],
    },
    {
      provide: AfwezigheidBijhouden,
      useFactory: (databases: GemeenteDatabases) =>
        new AfwezigheidBijhouden(new AfwezigheidOpslag(databases), () => vandaagInNederland()),
      inject: [GemeenteDatabases],
    },
    {
      provide: MeldingIndienen,
      useFactory: (zaken: ZaakOpslag, koppelen: PersoonKoppelen, verdelen: MeldingVerdelen) =>
        new MeldingIndienen(zaken, koppelen, randomUUID, () => nuAlsTijdstip(), verdeelNaOntvangst(verdelen)),
      inject: [ZaakOpslag, PersoonKoppelen, MeldingVerdelen],
    },
    {
      provide: ContactmomentVastleggen,
      useFactory: (zaken: ZaakOpslag) => new ContactmomentVastleggen(zaken, () => nuAlsTijdstip(), randomUUID),
      inject: [ZaakOpslag],
    },
    {
      provide: ContactmomentRegistreren,
      useFactory: (zaken: ZaakOpslag, koppelen: PersoonKoppelen, verdelen: MeldingVerdelen) =>
        new ContactmomentRegistreren(zaken, koppelen, randomUUID, () => nuAlsTijdstip(), verdeelNaOntvangst(verdelen)),
      inject: [ZaakOpslag, PersoonKoppelen, MeldingVerdelen],
    },
    {
      provide: EigenZaakInzien,
      useFactory: (portaal: PortaalOpslag, audit: Audittrail) =>
        new EigenZaakInzien(portaal, audit, () => vandaagInNederland()),
      inject: [PortaalOpslag, Audittrail],
    },
    {
      provide: EigenMeldingenBekijken,
      useFactory: (portaal: PortaalOpslag, audit: Audittrail) => new EigenMeldingenBekijken(portaal, audit),
      inject: [PortaalOpslag, Audittrail],
    },
    {
      provide: EigenGegevensInzien,
      useFactory: (brp: GesimuleerdeBrp, portaal: PortaalOpslag, audit: Audittrail) =>
        new EigenGegevensInzien(brp, portaal, audit),
      inject: [GesimuleerdeBrp, PortaalOpslag, Audittrail],
    },
  ],
  // Voor de lijst met berichten van alle domeinen (ADR-0031, aanvulling 2026-12-22).
  exports: [Berichten, WmoRaadplegingen],
})
export class WmoMeldingModule {}
