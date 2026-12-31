import type { Beleidswens } from '../../inkomen/domain/beleid.js';
import type { Parameterrij } from '../../inkomen/domain/parameters.js';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Weekteller } from '../../gebruik/domain/maandoverzicht.js';
import type { Ondertekening, Ondertekeningsrij } from '../../ondertekening/domain/ondertekening.js';
import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import type { Regelversie, Verdeelsoort } from '../../wmo-melding/domain/verdeelregel.js';
import type { Wijkteamrij } from '../../wmo-melding/domain/wijkteam.js';
import type { AangebodenAantal, Aanbodstand, Vastlegging } from '../domain/aanbod-wijzigen.js';
import type { SoortTeamwijziging } from '../domain/beheer.js';
import type { Inrichtingswijziging } from '../domain/inrichting.js';
import type { Controle, Controlerij } from '../../controle/domain/controle.js';
import type { Signaalgrensrij, Termijn } from '../../signaalgrens/domain/signaalgrens.js';
import type { AangebodenBesluiten } from '../domain/controle-wijzigen.js';
import type { LopendeZaken } from '../domain/signaalgrens-wijzigen.js';
import type { Bezetting, Onverdeeld, Verdeelkeuze } from '../domain/verdeelregel-wijzigen.js';
import type { Onderwerp, Voorstel, Voorstelwens } from '../domain/voorstel.js';

/** Wie beheert: het interne ID uit het token, de gemeente uit de issuer en de rollen (ADR-0014). */
export interface Beheerder {
  readonly id: string;
  readonly gemeente: GemeenteId;
  readonly rollen: readonly string[];
  /** De naam uit het token, als de inlogdienst hem geeft (ADR-0034, aanvulling 2026-12-29). */
  readonly naam?: string;
}

export interface TeamRij {
  readonly id: string;
  readonly naam: string;
  /** Het domein van het team; verandert nooit (ADR-0042). */
  readonly domein: Domein;
  /** Of dit het team is dat de nieuwe zaken van zijn domein krijgt (AUD-017). */
  readonly ontvangtNieuweZaken: boolean;
}

export interface LidRij {
  readonly team: string;
  readonly medewerker: string;
  readonly rol: RolInTeam;
  /** De weergavenaam, of null als de medewerker geen rij in `medewerker` heeft (ADR-0034). */
  readonly naam: string | null;
  /** Of de medewerker ooit inlogde (AUD-018). */
  readonly ingelogd: boolean;
}

export interface MedewerkerRij {
  readonly id: string;
  readonly naam: string;
  /** Of de medewerker ooit inlogde (AUD-018). */
  readonly ingelogd: boolean;
}

/** Een medewerker bij een wijziging: het ID, en de naam van nu of null als die er niet is. Van wie de wijziging deed, telt eerst de naam uit de inlog. */
export interface Wie {
  readonly id: string;
  readonly naam: string | null;
}

/** Eén wijziging van een team (R-023, AUD-075). Wat niet bij de soort hoort, is null. */
export interface Teamwijziging {
  readonly tijdstip: Date;
  readonly soort: SoortTeamwijziging;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde, met de beheerrol van de database. */
  readonly door: Wie | null;
  /** De naam die het team kreeg, en de naam ervoor. */
  readonly naam: string | null;
  readonly naamOud: string | null;
  /** Van wie het lidmaatschap is, en met welke rol. */
  readonly lid: Wie | null;
  readonly rol: RolInTeam | null;
}

/** Eén vastlegging van wie er ondertekent (R-074), zoals de beheerder haar terugziet. */
export interface Ondertekeningswijziging extends Ondertekening {
  /** null bij wat er al stond toen het platform dit ging bijhouden. */
  readonly tijdstip: Date | null;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
  readonly door: Wie | null;
  readonly soort: 'beginstand' | 'vastgelegd' | 'ingetrokken';
  readonly ingangsdag: Kalenderdatum;
}

/** Wat er aan het aanbod kan veranderen, zoals de beheerder het terugziet (R-075). */
export type SoortAanbodwijziging = 'beginstand' | 'toegevoegd' | 'gewijzigd' | 'ingetrokken' | 'verwijderd';

/** Eén vastlegging in het aanbod. Wat niet bij het onderdeel hoort, is null. */
export interface Aanbodwijzigingsrij {
  /** null bij wat er al stond toen het platform dit ging bijhouden. */
  readonly tijdstip: Date | null;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
  readonly door: Wie | null;
  readonly soort: SoortAanbodwijziging;
  readonly onderdeel: 'aanbieder' | 'voorziening' | 'product' | 'jeugdproduct';
  /** De ID's; de naam van nu staat in het overzicht zelf. */
  readonly voorziening: string | null;
  readonly aanbieder: string | null;
  /** Alleen bij een aanbieder of een voorziening: de naam die er toen kwam, en die ervoor. */
  readonly naam: string | null;
  readonly naamOud: string | null;
  readonly agbCode: string | null;
  readonly categorie: string | null;
  readonly code: string | null;
  /** null bij een product: het geldt vanaf het begin. */
  readonly ingangsdag: Kalenderdatum | null;
  readonly laatsteDag: Kalenderdatum | null;
  readonly laatsteDagOud: Kalenderdatum | null;
}

/** Eén vastlegging van hoe een team verdeelt (R-076), zoals de beheerder haar terugziet. */
export interface Verdeelregelwijziging {
  /** null bij wat er al stond toen het platform dit ging bijhouden. */
  readonly tijdstip: Date | null;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
  readonly door: Wie | null;
  readonly soort: 'beginstand' | 'vastgelegd' | 'ingetrokken' | 'verwijderd';
  readonly verdeling: Verdeelsoort;
  /** null: het geldt vanaf het begin. */
  readonly ingangsdag: Kalenderdatum | null;
}

/** Eén vastlegging van een signaalgrens (R-077), zoals de beheerder haar terugziet. */
export interface Signaalgrenswijziging {
  readonly tijdstip: Date;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde. */
  readonly door: Wie | null;
  readonly soort: 'vastgelegd' | 'ingetrokken';
  /** null als de wijziging voor deze dag is ingetrokken. */
  readonly dagen: number | null;
  readonly ingangsdag: Kalenderdatum;
}

/** Een wijk uit de tabel van het CBS (R-081). */
export interface Wijkrij {
  readonly code: string;
  readonly naam: string;
  readonly vervallen: boolean;
}

/** Eén vastlegging over het team van een wijk (R-082), zoals de beheerder haar terugziet. */
export interface Wijkteamwijziging {
  readonly tijdstip: Date;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde. */
  readonly door: Wie | null;
  readonly soort: 'vastgelegd' | 'ingetrokken';
  readonly wijkcode: string;
  /** null als de wijk vanaf dan geen team heeft, en bij wat is ingetrokken. */
  readonly team: { readonly id: string; readonly naam: string } | null;
  readonly ingangsdag: Kalenderdatum;
}

/** Eén vastlegging van een controle (R-078), zoals de beheerder haar terugziet. */
export interface Controlewijziging {
  /** null bij wat er al stond toen het platform dit ging bijhouden. */
  readonly tijdstip: Date | null;
  /** De beheerder die het deed, of null als het buiten de werkplek om gebeurde of er al stond. */
  readonly door: Wie | null;
  readonly soort: 'beginstand' | 'vastgelegd' | 'ingetrokken';
  /** null als de wijziging voor deze dag is ingetrokken. */
  readonly aan: boolean | null;
  readonly ingangsdag: Kalenderdatum;
  /** Het voorstel waarmee een tweede persoon dit goedkeurde; dan is `door` de goedkeurder. Anders null (R-079). */
  readonly voorstel: { readonly door: Wie; readonly waarom: string } | null;
}

/** Eén vastlegging van het beleid voor bijzondere bijstand (R-080), zoals de beheerder haar terugziet. */
export interface Beleidswijziging {
  readonly tijdstip: Date;
  /** Wie het goedkeurde, of null als het buiten de werkplek om gebeurde. */
  readonly door: Wie | null;
  readonly ingangsdag: Kalenderdatum;
  readonly laatsteDag: Kalenderdatum;
  readonly bron: string;
  readonly voorstel: { readonly door: Wie; readonly waarom: string } | null;
}

/** Wat een beheerder voorstelt: over één controle, of over het hele beleid. */
export type NieuwVoorstel = (Voorstelwens | { readonly soort: 'beleid'; readonly beleid: Beleidswens }) & {
  readonly waarom: string;
  readonly versie: number;
};

/** Een voorstel (R-079, R-080) met wie het deed en wat ermee gebeurde. */
export interface Voorstelrij {
  readonly voorstel: Voorstel;
  readonly tijdstip: Date;
  readonly door: Wie;
  /** null zolang niemand het afhandelde; of het nog open is, volgt uit de dag en de controle. */
  readonly afgehandeld: { readonly tijdstip: Date; readonly door: Wie; readonly reden: string | null } | null;
}

/** De instelling van de gemeente (R-007, R-029 en R-030; R-043 van jeugd). Welk team nieuwe zaken krijgt, staat bij de teams. */
export interface Instelling {
  /** Of een collega een besluit van de Wmo toetst voordat het wordt vastgesteld (R-029). */
  readonly toets: 'altijd' | 'nooit';
  /** Of wie het verslag of het concept schreef, het besluit van de Wmo mag vaststellen (R-030). */
  readonly voorbereiderMagVaststellen: boolean;
  /** Per domein de functie onder een besluit van vandaag en het mandaatbesluit; null als de gemeente ze niet instelde (R-074). */
  readonly ondertekening: readonly (Ondertekening & { readonly domein: Domein })[];
  readonly meldenNamensAnder: boolean;
  /** De afzender in een bericht aan een aanbieder (R-031 van wmo-aanvraag). */
  readonly gemeentecode: string | null;
  /** Het artikel uit de verordening waarmee een consulent jeugdhulp afwijst om eigen mogelijkheden (R-093 van jeugd); null zonder Jeugd. */
  readonly eigenMogelijkheden: { readonly artikel: string | null } | null;
}

/** Hoe een team van de Wmo vandaag verdeelt (R-009 en R-076). Elk team staat erin, ook als het niet automatisch verdeelt. */
export interface VerdeelregelRij {
  readonly team: { readonly id: string; readonly naam: string };
  readonly soort: Verdeelsoort;
  /** De versie die nu geldt; null als er voor dit team nog niets geldt. */
  readonly versie: number | null;
}

/** De inrichting van een gemeente zoals ze nu is (R-050, AUD-014). */
export interface Inrichtingsrijen {
  /** null als de gemeente nog geen instelling heeft. */
  readonly instelling: Instelling | null;
  readonly voorzieningen: readonly { readonly domein: Domein; readonly naam: string }[];
  readonly producten: readonly {
    readonly domein: Domein;
    readonly voorziening: string;
    readonly aanbieder: string;
    readonly categorie: string;
    readonly code: string;
    /** De eigen laatste dag van het product, JJJJ-MM-DD, of null; die van de aanbieder staat bij de aanbieder. */
    readonly laatsteDag: string | null;
  }[];
  readonly aanbieders: readonly {
    readonly naam: string;
    readonly agbCode: string;
    readonly laatsteDag: string | null;
  }[];
  readonly bewaartermijnen: readonly {
    readonly domein: Domein;
    readonly nummer: string;
    readonly omschrijving: string;
    /** In jaren of in weken; het andere is null. */
    readonly jaren: number | null;
    readonly weken: number | null;
    readonly grondslag: string;
  }[];
  /** Alle bedragen en percentages van Inkomen, ook wat voorbij of gecorrigeerd is (ADR-0048). */
  readonly parameters: readonly Parameterrij[];
  readonly verdeelregels: readonly VerdeelregelRij[];
  /** Vanaf hoeveel dagen een termijn vandaag op `let op` staat, van de domeinen die de gemeente gebruikt (R-077). */
  readonly signaalgrenzen: readonly { readonly termijn: Termijn; readonly dagen: number }[];
  /** De laatste wijziging per tabel, en bij de instelling per veld (migratie 0078). */
  readonly wijzigingen: readonly Inrichtingswijziging[];
}

/**
 * De opslag van het beheer binnen één transactie in de database van één gemeente, als `teambeheer_<gemeente>`
 * (migratie 0027). Elke wijziging laat via de trigger van migratie 0026 een rij in de geschiedenis en een auditregel
 * na, met de beheerder als actor; de weigeringen en het raadplegen schrijft de use case met `schrijfAudit`.
 */
export interface Beheeropslag {
  /** Dezelfde lock op het team als bij verdelen, herverdelen en overdragen (ADR-0033, BE-T3). */
  vergrendelTeam(team: string): Promise<void>;
  /** Een lock op het ID van een medewerker: twee keer tegelijk toevoegen geeft zo geen 500 (LES-0015). */
  vergrendelMedewerker(medewerker: string): Promise<void>;
  teams(): Promise<TeamRij[]>;
  team(id: string): Promise<TeamRij | undefined>;
  leden(teams: readonly string[]): Promise<LidRij[]>;
  /** De nieuwste wijzigingen van dit team, de laatste eerst, hoogstens `hoogstens` (migratie 0077). */
  wijzigingen(team: string, hoogstens: number): Promise<Teamwijziging[]>;
  medewerkers(): Promise<MedewerkerRij[]>;
  medewerker(id: string): Promise<MedewerkerRij | undefined>;
  /**
   * Hoeveel zaken in het team nog werk zijn van deze medewerker, in elk domein (BH8; ADR-0042, optie 4A). Bij de Wmo: de
   * meldingen met een status anders dan `afgerond` of met een open taak (ADR-0038, optie 6A).
   */
  openWerk(team: string, medewerker: string): Promise<number>;
  /** Het team dat de nieuwe zaken van dit domein krijgt, of null als het domein uit staat (AUD-017). */
  ontvangendTeam(domein: Domein): Promise<string | null>;
  /**
   * Kiest het team dat voortaan de nieuwe zaken van dit domein krijgt. De trigger van migratie 0065 legt de wijziging vast, met het doel
   * `inrichting beheren`; is het dit team al, dan verandert er niets en komt er niets bij.
   */
  kiesOntvangendTeam(domein: Domein, team: string): Promise<void>;
  maakTeam(team: Omit<TeamRij, 'ontvangtNieuweZaken'>): Promise<void>;
  hernoemTeam(team: Pick<TeamRij, 'id' | 'naam'>): Promise<void>;
  voegLidToe(team: string, medewerker: string, rol: RolInTeam): Promise<void>;
  beeindigLid(team: string, medewerker: string, rol: RolInTeam): Promise<void>;
  voegMedewerkerToe(medewerker: Pick<MedewerkerRij, 'id' | 'naam'>): Promise<void>;
  wijzigNaam(medewerker: Pick<MedewerkerRij, 'id' | 'naam'>): Promise<void>;
  /** De naam uit de inlog van wie beheert of goedkeurt (migratie 0127), of null. Die lijst staat los van de medewerkers: wie erin staat, is geen teamlid te maken. */
  beheerdernaam(id: string): Promise<string | null>;
  /** Voegt de naam toe, of vervangt de vorige. Zonder trigger: de use case schrijft de auditregel. */
  bewaarBeheerdernaam(id: string, naam: string): Promise<void>;
  /** Een lock per domein: twee beheerders leggen niet tegelijk iets anders vast (LES-0015). */
  vergrendelOndertekening(domein: Domein): Promise<void>;
  /** Alle vastleggingen van dit domein (R-074); wat er geldt, volgt daaruit. */
  ondertekeningen(domein: Domein): Promise<Ondertekeningsrij[]>;
  /** De nieuwste vastleggingen, de laatste eerst, hoogstens `hoogstens` (migratie 0117). */
  ondertekeningswijzigingen(domein: Domein, hoogstens: number): Promise<Ondertekeningswijziging[]>;
  /** Hoeveel aangeboden besluiten van dit domein op een antwoord wachten, per ondertekening; geen zaken. */
  aangebodenOndertekeningen(domein: Domein): Promise<readonly (Ondertekening & { readonly aantal: number })[]>;
  /** De trigger legt haar vast, met het doel `inrichting beheren`. */
  voegOndertekeningToe(domein: Domein, rij: Ondertekening & { readonly geldtVan: Kalenderdatum }): Promise<void>;
  trekOndertekeningIn(domein: Domein, geldtVan: Kalenderdatum): Promise<void>;
  /** Eén lock op het hele aanbod: twee beheerders wijzigen het niet tegelijk (LES-0015). */
  vergrendelAanbod(): Promise<void>;
  /** De aanbieders, de voorzieningen en alles wat er over de producten is vastgelegd (R-075). */
  aanbod(): Promise<Aanbodstand>;
  /** De nieuwste wijzigingen, de laatste eerst, hoogstens `hoogstens` (migratie 0119). */
  aanbodwijzigingen(hoogstens: number): Promise<Aanbodwijzigingsrij[]>;
  /** Hoeveel aangeboden besluiten op een antwoord wachten, per product en ingangsdatum; geen zaken. */
  aangebodenProducten(): Promise<readonly AangebodenAantal[]>;
  /** De triggers leggen het vast, met het doel `inrichting beheren`. */
  legAanbodVast(vastleggingen: readonly Vastlegging[]): Promise<void>;
  /** Alles wat er over de verdeelregel van dit team is vastgelegd (R-076); wat er geldt, volgt daaruit. */
  verdeelregelversies(team: string): Promise<Regelversie[]>;
  /** De nieuwste vastleggingen, de laatste eerst, hoogstens `hoogstens` (migratie 0120). */
  verdeelregelwijzigingen(team: string, hoogstens: number): Promise<Verdeelregelwijziging[]>;
  /** Hoeveel consulenten van dit team er op deze dag meedoen. Alleen aantallen: wie er afwezig is, ziet het beheer niet (BE-I1). */
  verdeelbezetting(team: string, dag: Kalenderdatum): Promise<Bezetting>;
  /** Hoeveel nieuwe meldingen er in dit team nu zonder consulent liggen; geen zaken. */
  onverdeeld(team: string): Promise<Onverdeeld>;
  /** Een nieuwe versie, boven de hoogste. De trigger legt haar vast, met het doel `inrichting beheren`. */
  voegVerdeelregelToe(
    team: string,
    versie: { readonly soort: Verdeelkeuze; readonly geldtVan: Kalenderdatum; readonly ingetrokken: boolean },
  ): Promise<void>;
  /** Een lock per termijn: twee beheerders leggen niet tegelijk iets anders vast (LES-0015). */
  vergrendelSignaalgrens(termijn: Termijn): Promise<void>;
  /** Alles wat er over de signaalgrenzen is vastgelegd (R-077); wat er geldt, volgt daaruit. */
  signaalgrenzen(): Promise<Signaalgrensrij[]>;
  /** De nieuwste vastleggingen van deze grens, de laatste eerst, hoogstens `hoogstens` (migratie 0121). */
  signaalgrenswijzigingen(termijn: Termijn, hoogstens: number): Promise<Signaalgrenswijziging[]>;
  /** Van hoeveel zaken deze termijn loopt, per begindag; geen zaken (migratie 0121). */
  lopendeZaken(termijn: Termijn): Promise<LopendeZaken[]>;
  /** Een nieuwe rij; zonder aantal dagen trekt ze in wat er op die dag zou ingaan. De trigger legt haar vast, met het doel `inrichting beheren`. */
  voegSignaalgrensToe(rij: Omit<Signaalgrensrij, 'volgnummer'>): Promise<void>;
  /** Een lock per wijk: twee beheerders leggen niet tegelijk iets anders vast (LES-0015). */
  vergrendelWijk(wijkcode: string): Promise<void>;
  /** De wijken uit de laatst ingelezen tabel en wat er eerder in stond, met haar peildatum (R-081). */
  wijken(): Promise<{ readonly peildatum: Kalenderdatum | null; readonly wijken: readonly Wijkrij[] }>;
  /** Alles wat er over de teams van de wijken is vastgelegd (R-082); wat er geldt, volgt daaruit. */
  wijkteams(): Promise<readonly Wijkteamrij[]>;
  /** De nieuwste vastleggingen over alle wijken, de laatste eerst, hoogstens `hoogstens` (migratie 0126). */
  wijkteamwijzigingen(hoogstens: number): Promise<Wijkteamwijziging[]>;
  /** Een nieuwe rij. De trigger legt haar vast, met het doel `inrichting beheren`. */
  voegWijkteamToe(rij: Omit<Wijkteamrij, 'id'>): Promise<void>;
  /** Een lock per controle: twee beheerders leggen niet tegelijk iets anders vast (LES-0015). */
  vergrendelControle(controle: Controle): Promise<void>;
  /** Alles wat er over de controles is vastgelegd (R-078); wat er geldt, volgt daaruit. */
  controles(): Promise<readonly Controlerij[]>;
  /** De nieuwste vastleggingen van deze controle, de laatste eerst, hoogstens `hoogstens` (migratie 0122). */
  controlewijzigingen(controle: Controle, hoogstens: number): Promise<Controlewijziging[]>;
  /** Hoeveel aangeboden besluiten van de Wmo op een antwoord wachten, met en zonder toets; geen zaken (migratie 0122). */
  aangebodenPerToets(): Promise<readonly AangebodenBesluiten[]>;
  /** Een nieuwe rij. De trigger legt haar vast, met het doel `inrichting beheren`. Uitzetten kan alleen met `keurVoorstelGoed`. */
  zetControleAan(controle: Controle, geldtVan: Kalenderdatum): Promise<void>;
  /** Haalt een geplande "uit" weg. Een geplande "aan" weigert de database zonder voorstel (migratie 0123). */
  trekControleIn(controle: Controle, geldtVan: Kalenderdatum): Promise<void>;
  /** Eén lock op het beleid voor bijzondere bijstand (LES-0015). */
  vergrendelBeleid(): Promise<void>;
  /** Alle bedragen en percentages van Inkomen, ook de landelijke (R-080); wat er geldt, volgt daaruit. */
  parameters(): Promise<readonly Parameterrij[]>;
  /** De nieuwste vastleggingen van het beleid, de laatste eerst, hoogstens `hoogstens` (migratie 0124). */
  beleidswijzigingen(hoogstens: number): Promise<Beleidswijziging[]>;
  /** De nieuwste voorstellen, het laatste eerst, hoogstens `hoogstens` (migratie 0123). */
  voorstellen(hoogstens: number): Promise<Voorstelrij[]>;
  laatsteVoorstel(onderwerp: Onderwerp): Promise<Voorstelrij | null>;
  voorstel(nummer: number): Promise<Voorstelrij | null>;
  /** De trigger legt het vast, met wie het doet en het doel `inrichting beheren`. */
  doeVoorstel(voorstel: NieuwVoorstel): Promise<void>;
  /** Met het doel `inrichting beheren`. */
  trekVoorstelIn(nummer: number): Promise<void>;
  /** Met het doel `inrichting goedkeuren`: de afhandeling, en de wijziging van de controle of het beleid erbij. */
  keurVoorstelGoed(voorstel: Voorstel): Promise<void>;
  /** Met het doel `inrichting goedkeuren`. */
  wijsVoorstelAf(nummer: number, reden: string): Promise<void>;
  /** Of de gemeente telt welke schermen gebruikt worden (R-087). */
  teltGebruik(): Promise<boolean>;
  /** Zet het tellen aan of uit; false als het al zo stond. De trigger legt het vast, met het doel `inrichting beheren`. */
  zetGebruikTellen(tellen: boolean): Promise<boolean>;
  /** Alle tellers: aantallen per week, zonder persoon, team of zaak (migratie 0128). */
  gebruikstellers(): Promise<readonly Weekteller[]>;
  wisGebruikstellers(): Promise<void>;
  /** De inrichting van de gemeente, alleen om te lezen (AUD-014). */
  inrichting(): Promise<Inrichtingsrijen>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Beheertransacties {
  /**
   * Eén transactie met de beheerder als actor van de trigger (`uitvoeringsplatform.actor` en `uitvoeringsplatform.doel`
   * met `set_config(..., true)`). Een lock die te lang wacht, wordt `MeldingBezet` (ADR-0033).
   */
  binnen<T>(gemeente: GemeenteId, actor: string, werk: (opslag: Beheeropslag) => Promise<T>): Promise<T>;
}
