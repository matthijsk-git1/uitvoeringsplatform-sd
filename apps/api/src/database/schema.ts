import type { ColumnType, Generated } from 'kysely';

/** Databaseschema van een gemeentedatabase, met de hand bijgehouden (ADR-0011). */
export interface Schema {
  melding: MeldingTabel;
  audit: AuditTabel;
  team: TeamTabel;
  teamlid: TeamlidTabel;
  medewerker: MedewerkerTabel;
  beheerdernaam: BeheerdernaamTabel;
  ooit_ingelogd: OoitIngelogdTabel;
  wijk: WijkTabel;
  adreswijk: AdreswijkTabel;
  wijktabel: WijktabelTabel;
  wijkteam: WijkteamTabel;
  wijkteam_wijziging: WijkteamWijzigingView;
  team_geschiedenis: TeamGeschiedenisTabel;
  teamlid_geschiedenis: TeamlidGeschiedenisTabel;
  medewerker_geschiedenis: MedewerkerGeschiedenisTabel;
  teamwijziging: TeamwijzigingView;
  inrichting_laatst_gewijzigd: InrichtingLaatstGewijzigdView;
  inrichting_geschiedenis: InrichtingGeschiedenisTabel;
  herkomst: HerkomstTabel;
  persoon: PersoonTabel;
  betrokkenheid: BetrokkenheidTabel;
  taak: TaakTabel;
  verslag: VerslagTabel;
  verdeelregel: VerdeelregelTabel;
  verdeelregel_wijk: VerdeelregelWijkTabel;
  verdeelregel_wijziging: VerdeelregelWijzigingView;
  onverdeelde_melding: OnverdeeldeMeldingView;
  afwezigheid: AfwezigheidTabel;
  toewijzing: ToewijzingTabel;
  signaal: SignaalTabel;
  verslagconcept: VerslagconceptTabel;
  conceptonderwerp: OnderwerpTabel;
  verslagversie: VerslagversieTabel;
  versieonderwerp: OnderwerpTabel & { versie: number };
  instemming_portaal: InstemmingPortaalTabel;
  reactie: ReactieTabel;
  correctieverzoek: CorrectieverzoekTabel;
  correctieafhandeling: CorrectieafhandelingTabel;
  taakafhandeling: TaakafhandelingTabel;
  document: DocumentTabel;
  documentvrijgave: DocumentvrijgaveTabel;
  contactmoment: ContactmomentTabel;
  contactmomentmelding: ContactmomentmeldingTabel;
  bericht: BerichtTabel;
  kennisgevingvoorkeur: KennisgevingvoorkeurTabel;
  kennisgevingverzending: KennisgevingverzendingTabel;
  kennisgeving_opnieuw_instellen: KennisgevingOpnieuwInstellenTabel;
  gemeente_instelling: GemeenteInstellingTabel;
  gebruiksteller: GebruikstellerTabel;
  ondertekening: OndertekeningTabel;
  ondertekening_wijziging: OndertekeningWijzigingView;
  aangeboden_ondertekening: AangebodenOndertekeningView;
  signaalgrens: SignaalgrensTabel;
  signaalgrens_wijziging: SignaalgrensWijzigingView;
  controle: ControleTabel;
  controle_wijziging: ControleWijzigingView;
  voorstel: VoorstelTabel;
  beleid_wijziging: BeleidWijzigingView;
  voorstel_afhandeling: VoorstelAfhandelingTabel;
  voorziening: VoorzieningTabel;
  aanvraag: AanvraagTabel;
  conceptbeschikking: ConceptbeschikkingTabel;
  aanbieding: AanbiedingTabel;
  toets: ToetsTabel;
  beschikking: BeschikkingTabel;
  beschikking_verzending: BeschikkingVerzendingTabel;
  aanvraagintrekking: AanvraagintrekkingTabel;
  reactieverzoek: ReactieverzoekTabel;
  doorsturing: DoorsturingTabel;
  zaaksluiting: ZaaksluitingTabel;
  gesloten_melding: GeslotenMeldingView;
  bericht_zonder_mail: BerichtZonderMailView;
  aanvulverzoek: AanvulverzoekTabel;
  aanvulontvangst: AanvulontvangstTabel;
  reactie_op_verzoek: ReactieOpVerzoekTabel;
  beslisuitstel: BeslisuitstelTabel;
  aanbieder: AanbiederTabel;
  voorziening_product: ProductTabel;
  aanbod_wijziging: AanbodWijzigingView;
  aangeboden_product: AangebodenProductView;
  aanvraag_per_voorziening: AanvraagPerVoorzieningView;
  toewijzing_aanbieder: ToewijzingAanbiederTabel;
  uitgaand_bericht: UitgaandBerichtTabel;
  verzendpoging: VerzendpogingTabel;
  retourbericht: RetourberichtTabel;
  nagebootste_keten_aanwijzing: NagebootsteKetenAanwijzingTabel;
  bewaarcategorie: BewaarcategorieTabel;
  parameter: ParameterTabel;
  inkomensaanvraag: InkomensaanvraagTabel;
  inkomensfeit: InkomensfeitTabel;
  inkomensrekening: InkomensrekeningTabel;
  inkomensdocument: InkomensdocumentTabel;
  inkomensbericht: InkomensberichtTabel;
  inkomenskennisgeving: KennisgevingverzendingTabel;
  inkomensbericht_voor_kennisgeving: InkomensberichtVoorKennisgevingView;
  inkomenstoewijzing: InkomenstoewijzingTabel;
  inkomensoppakking: InkomensoppakkingTabel;
  inkomen_open_werk: InkomenOpenWerkView;
  inkomensraadsbesluit: InkomensraadsbesluitTabel;
  inkomensmelding: InkomensmeldingTabel;
  inkomensafhandeling: InkomensafhandelingTabel;
  inkomensstukafhandeling: InkomensstukafhandelingTabel;
  inkomenssluiting: InkomenssluitingTabel;
  gesloten_inkomensdossier: GeslotenInkomensdossierView;
  inkomensvernietigingsoordeel: InkomensvernietigingsoordeelTabel;
  inkomensaanvulling: InkomensaanvullingTabel;
  inkomensontvangst: InkomensontvangstTabel;
  inkomensbeoordeling: InkomensbeoordelingTabel;
  inkomensberekening: InkomensberekeningTabel;
  inkomensberekening_feit: InkomensberekeningFeitTabel;
  inkomensberekening_parameter: InkomensberekeningParameterTabel;
  inkomensberekening_andere_kosten: InkomensberekeningAndereKostenTabel;
  inkomensbesluitconcept: InkomensbesluitconceptTabel;
  inkomensaanbieding: InkomensaanbiedingTabel;
  inkomensbesluit: InkomensbesluitTabel;
  inkomensterugsturing: InkomensterugsturingTabel;
  inkomensbekendmaking: InkomensbekendmakingTabel;
  inkomensbekendmaking_verbetering: InkomensbekendmakingVerbeteringTabel;
  geldende_inkomensbekendmaking: GeldendeInkomensbekendmakingView;
  inkomensinstemming: InkomensinstemmingTabel;
  betaalopdracht: BetaalopdrachtTabel;
  betaalrekening: BetaalrekeningTabel;
  betaalvrijgave: BetaalvrijgaveTabel;
  betaalpoging: BetaalpogingTabel;
  betaalantwoord: BetaalantwoordTabel;
  betaalafhandeling: BetaalafhandelingTabel;
  betaalbeslissing: BetaalbeslissingTabel;
  betaalstop: BetaalstopTabel;
  betaalvergelijking: BetaalvergelijkingTabel;
  betaling_nagegaan: BetalingNagegaanTabel;
  betaalhervatting: BetaalhervattingTabel;
  betaling_bij_besluit: BetalingBijBesluitView;
  betaallijst: BetaallijstTabel;
  gevonden_betaling: GevondenBetalingTabel;
  gevonden_betaling_uitkomst: GevondenBetalingUitkomstTabel;
  betaling_zonder_aanvraag: BetalingZonderAanvraagView;
  betaallijst_te_lezen: BetaallijstTeLezenView;
  bekend_betaalkenmerk: BekendBetaalkenmerkView;
  betaling_voor_betaler: BetalingVoorBetalerView;
  betaling_om_aan_te_bieden: BetalingOmAanTeBiedenView;
  draagkrachtperiode: DraagkrachtperiodeTabel;
  draagkrachtvaststelling: DraagkrachtvaststellingTabel;
  draagkrachtverbruik: DraagkrachtverbruikTabel;
  inkomensberekening_draagkracht: InkomensberekeningDraagkrachtTabel;
  vernietigingsoordeel: VernietigingsoordeelTabel;
  vernietigingsverklaring: VernietigingsverklaringTabel;
  te_vernietigen_object: TeVernietigenObjectTabel;
  jeugdaanvraag: JeugdaanvraagTabel;
  jeugdinstemming: JeugdinstemmingTabel;
  jeugdbetrokkenheid: JeugdbetrokkenheidTabel;
  jeugdbevoegdheid: JeugdbevoegdheidTabel;
  jeugdtoewijzing: JeugdtoewijzingTabel;
  jeugdoppakking: JeugdoppakkingTabel;
  jeugdandereouder: JeugdandereouderTabel;
  jeugdblokkade: JeugdblokkadeTabel;
  jeugdbeoordeling: JeugdbeoordelingTabel;
  jeugddocument: JeugddocumentTabel;
  jeugddocumentvrijgave: JeugddocumentvrijgaveTabel;
  jeugdwoonplaats: JeugdwoonplaatsTabel;
  jeugdproduct: ProductTabel;
  jeugdbesluitconcept: JeugdbesluitconceptTabel;
  jeugdaanbieding: JeugdaanbiedingTabel;
  jeugdterugsturing: JeugdterugsturingTabel;
  jeugdbesluit: JeugdbesluitTabel;
  jeugdbesluit_verzending: JeugdbesluitVerzendingTabel;
  jeugdbericht: JeugdberichtTabel;
  jeugdkennisgeving: JeugdkennisgevingTabel;
  jeugdbericht_voor_kennisgeving: JeugdberichtVoorKennisgevingView;
  jeugdtaakafsluiting: JeugdtaakafsluitingTabel;
  jeugdsluiting: JeugdsluitingTabel;
  jeugddoorsturing: JeugddoorsturingTabel;
  jeugdzaaksluiting: JeugdzaaksluitingTabel;
  gesloten_jeugddossier: GeslotenJeugddossierView;
  jeugdintrekking: JeugdintrekkingTabel;
  jeugdreactieverzoek: ReactieverzoekTabel;
  jeugdreactie: ReactieOpVerzoekTabel;
  jeugdaanvulverzoek: JeugdaanvulverzoekTabel;
  jeugdaanvulontvangst: JeugdaanvulontvangstTabel;
  jeugdbeslisuitstel: BeslisuitstelTabel;
  jeugdaanbiedertoewijzing: JeugdaanbiedertoewijzingTabel;
  jeugduitgaandbericht: JeugduitgaandberichtTabel;
  jeugdontvangenbericht: JeugdontvangenberichtTabel;
  jeugdverzoek: JeugdverzoekTabel;
  jeugdverwijzingstoets: JeugdverwijzingstoetsTabel;
  jeugdgezagsvraag: JeugdgezagsvraagTabel;
  jeugdgezagsdrager: JeugdgezagsdragerTabel;
  jeugdbriefopening: JeugdbriefopeningTabel;
  nagebootst_verzoekbericht: NagebootstVerzoekberichtTabel;
  jeugdverzendpoging: VerzendpogingTabel;
  jeugdretourbericht: RetourberichtTabel;
  jeugdtoewijzingstaak: JeugdtoewijzingstaakTabel;
  jeugdketen_aanwijzing: NagebootsteKetenAanwijzingTabel;
  jeugdbericht_te_verzenden: JeugdberichtTeVerzendenView;
  jeugdberichtinhoud_te_verzenden: JeugdberichtinhoudTeVerzendenView;
  nagebootste_gezagsbron_aanwijzing: NagebootsteGezagsbronAanwijzingTabel;
}

export interface MeldingTabel {
  id: string;
  /** Het nummer voor mensen, zoals 2026-000123 (R-051; migratie 0080). De database geeft het; het geeft nooit toegang. */
  zaaknummer: ColumnType<string, string | undefined, never>;
  /** Kalenderdatum JJJJ-MM-DD, zonder tijdzone (zie pg-typeparser in gemeente-databases.ts). */
  meldingsdatum: string;
  /**
   * Het exacte ontvangsttijdstip (R-001); null bij meldingen van vóór migratie 0007. De app-rol mag
   * het niet wijzigen, net als de meldingsdatum.
   */
  ontvangen_op: ColumnType<Date | null, string | null | undefined, never>;
  /** Intern ID van de consulent, geen naam. */
  toegewezen_aan: string | null;
  /** nieuw | in behandeling | afgerond (R-004); standaard nieuw, met een check in de database. */
  status: ColumnType<string, string | undefined, string>;
  /** Het team waar de melding ligt; verplicht (ADR-0020). */
  team: string;
  /** Synthetische vrije tekst; kan gezondheidsgegevens bevatten (V13). Nooit loggen. */
  hulpvraag: ColumnType<string | null, string | null | undefined, string | null>;
  /** De wijk van het adres van de cliënt bij ontvangst (R-081); null als die onbekend is. */
  wijkcode: ColumnType<string | null, string | null | undefined, string | null>;
  /** Wat het opzoeken van de wijk opleverde (R-081; migratie 0125); null zolang er nog niet is gezocht. */
  wijkuitkomst: ColumnType<string | null, string | null | undefined, string>;
  /** De vastlegging die het team koos (R-082; migratie 0126), of null als het team niet uit de wijk volgt. Een bigint. */
  wijkteam: ColumnType<string | null, number | null | undefined, number | null>;
  /** De sleutel van de inzending uit het portaal (ADR-0046; migratie 0063); uniek, of null. Zegt niets over de inwoner. */
  inzending: ColumnType<string | null, string | null | undefined, never>;
}

/** Een wijk van deze gemeente uit de tabel van het CBS (R-081, B-108; migratie 0125). Alleen de beheerrol schrijft. */
export interface WijkTabel {
  /** Zes tekens; de eerste vier zijn de gemeentecode. */
  code: string;
  naam: string;
  /** Staat niet meer in de laatst ingelezen tabel. */
  vervallen: ColumnType<boolean, boolean | undefined, boolean>;
}

/** Een postcode met huisnummer en de wijk en buurt waar die ligt (R-081). Openbaar; zegt niets over wie er woont. */
export interface AdreswijkTabel {
  postcode: string;
  huisnummer: number;
  wijkcode: string;
  buurtcode: string;
}

/** Welk team de nieuwe meldingen uit een wijk krijgt (R-082, migratie 0126); groeit alleen. */
export interface WijkteamTabel {
  id: ColumnType<string, never, never>;
  wijkcode: ColumnType<string, string, never>;
  /** De ingangsdag, JJJJ-MM-DD; zonder is dat vandaag. Per dag telt het hoogste nummer. */
  geldt_van: ColumnType<string, string | undefined, never>;
  /** Null: vanaf deze dag geen team. */
  team: ColumnType<string | null, string | null, never>;
  /** Deze rij haalt weg wat er op `geldt_van` zou ingaan. */
  ingetrokken: ColumnType<boolean, boolean | undefined, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** Wat er over de teams van de wijken is vastgelegd, met wie en wanneer (migratie 0126). Alleen voor het beheer. */
export interface WijkteamWijzigingView {
  id: ColumnType<string, never, never>;
  wijkcode: ColumnType<string, never, never>;
  geldt_van: ColumnType<string, never, never>;
  team: ColumnType<string | null, never, never>;
  ingetrokken: ColumnType<boolean, never, never>;
  tijdstip: ColumnType<Date, never, never>;
  actor: ColumnType<string, never, never>;
  actortype: ColumnType<string, never, never>;
}

/** Elke keer dat de tabel van het CBS is ingelezen (R-081); groeit alleen. */
export interface WijktabelTabel {
  id: ColumnType<string, never, never>;
  /** Kalenderdatum JJJJ-MM-DD waarop het CBS de adressen telde. */
  peildatum: ColumnType<string, string, never>;
  adressen: ColumnType<number, number, never>;
  ingelezen_op: ColumnType<Date, never, never>;
  ingelezen_door: ColumnType<string, never, never>;
}

/** Waar een persoonsgegeven vandaan komt (ADR-0024 P2); zonder kopie van het BSN. */
export interface HerkomstTabel {
  id: Generated<string>;
  /** digid | brp | invoer, met een check in de database. */
  soort: string;
  tijdstip: Generated<Date>;
}

/** Eén persoon per gemeentedatabase (ADR-0024 P1); de app-rol mag lezen en toevoegen, niet wijzigen. */
export interface PersoonTabel {
  id: Generated<string>;
  /** Alleen hier; nooit in een URL, log of auditregel (P4). Uniek per gemeente. */
  bsn: string | null;
  bsn_herkomst: string | null;
  voornamen: string | null;
  achternaam: string | null;
  /** Kalenderdatum JJJJ-MM-DD. */
  geboortedatum: string | null;
  straat: string | null;
  huisnummer: string | null;
  postcode: string | null;
  woonplaats: string | null;
  gegevens_herkomst: string;
}

/** De rol van een persoon in één melding (ADR-0024 P1, P3). */
export interface BetrokkenheidTabel {
  melding: string;
  persoon: string;
  /** cliënt | melder namens, met een check in de database. */
  rol: string;
  /** Waarop de koppeling rust (R-006). */
  koppelgrond: string;
  koppelherkomst: string;
}

/**
 * Werk voor een medewerker: een mogelijke dubbele persoon (R-006), een overdracht (R-010) of een
 * correctieverzoek (R-017). De eigenaar en de status worden afgeleid, niet opgeslagen (ADR-0029; de kolommen
 * gingen weg in migratie 0018).
 */
export interface TaakTabel {
  id: Generated<string>;
  /** mogelijke dubbele persoon | overdracht | correctieverzoek | retourbericht; een check per soort bepaalt de verplichte kolommen. */
  soort: string;
  melding: string;
  persoon: string | null;
  kandidaat: string | null;
  /** Bij een taak correctieverzoek: het verzoek. */
  correctieverzoek: string | null;
  /** Bij een taak retourbericht: het uitgaande bericht waar ze over gaat (R-032; migratie 0034). */
  uitgaand_bericht: ColumnType<string | null, string | null | undefined, never>;
  /** Bij een taak retourbericht: afgekeurd | uitgebleven | niet verzonden (migratie 0042). */
  aanleiding: ColumnType<string | null, string | null | undefined, never>;
  aangemaakt: Generated<Date>;
}

/** Het afhandelen van een taak (ADR-0029): één per taak, alleen toevoegen. */
export interface TaakafhandelingTabel {
  taak: string;
  /** Intern ID van de medewerker. */
  afgehandeld_door: string;
  tijdstip: ColumnType<Date, string, never>;
  /** Alleen bij een taak `retourbericht` die is afgehandeld zonder opnieuw te versturen (R-033, migratie 0035). */
  reden: ColumnType<string | null, string | null | undefined, never>;
}

/** Kop van het verslag, één per melding (ADR-0028); de app-rol leest en voegt toe. */
export interface VerslagTabel {
  id: string;
  melding: string;
}

/** Het concept dat de consulent bijwerkt (ADR-0028). */
export interface VerslagconceptTabel {
  conceptversie: Generated<number>;
  verslag: string;
  bijgewerkt: ColumnType<Date, string, string>;
  /** Intern ID van de consulent. */
  bijgewerkt_door: string;
}

/** Eén van de zeven onderwerpen (B-001 art. 2.3.2 lid 4), in het concept of in een verstrekte versie. */
export interface OnderwerpTabel {
  verslag: string;
  /** a t/m g, met een check in de database. */
  letter: string;
  inhoud: string | null;
  niet_van_toepassing_reden: string | null;
  herkomst: string | null;
}

/** Een verstrekte versie: een momentopname waaraan de app-rol alleen toevoegt (ADR-0028). */
export interface VerslagversieTabel {
  verslag: string;
  versie: number;
  verstrekt_op: ColumnType<Date, string, never>;
  /** De persoon aan wie is verstrekt: de cliënt. */
  verstrekt_aan: string;
  verstrekt_door: string;
}

/** Alleen-lezen voor de app-rol (ADR-0020). */
export interface TeamTabel {
  id: string;
  naam: string;
  /** wmo | jeugd, met een check in de database; zonder opgave wmo. Verandert nooit (ADR-0042, migratie 0044). */
  domein: ColumnType<string, string | undefined, never>;
}

/** Lidmaatschap met een rol in het team; alleen-lezen voor de app-rol (ADR-0020). */
export interface TeamlidTabel {
  team: string;
  /** Intern ID van de medewerker (sub uit het token), geen naam. */
  medewerker: string;
  /** consulent | teamleider, of in een team van een ander domein de rollen van dat domein; de database toetst beide (0087). */
  rol: string;
}

/**
 * Een medewerker met een weergavenaam (ADR-0034, migratie 0020); alleen-lezen voor de app-rol. Geen foreign key
 * naar of van `teamlid`: een lid zonder rij hier heeft geen naam.
 */
/** De naam uit de inlog van wie beheert of goedkeurt (migratie 0127); geen medewerker en geen teamlid. */
export interface BeheerdernaamTabel {
  /** Intern ID van het account (sub uit het token). */
  id: string;
  /** Een persoonsgegeven; alleen op het scherm, nooit in een log of auditregel. */
  weergavenaam: string;
}

export interface MedewerkerTabel {
  /** Intern ID van de medewerker (sub uit het token). */
  id: string;
  /** Een persoonsgegeven van de medewerker; alleen op het scherm, nooit in een log of auditregel. */
  weergavenaam: string;
}

/**
 * Wie van de medewerkers ooit inlogde (AUD-018, migratie 0070): alleen dát het gebeurde, niet wanneer. De app-rol voegt toe en
 * leest, `teambeheer` leest. Geen foreign key: een medewerker zonder naam of team logt ook in.
 */
export interface OoitIngelogdTabel {
  /** Intern ID van de medewerker (sub uit het token). */
  medewerker: string;
}

/**
 * Wat er in de geschiedenis van teams, lidmaatschappen en medewerkers staat (migratie 0026, ADR-0035). Alleen de
 * trigger schrijft hier; geen rol heeft er rechten op. `beginstand` voor de rijen van vóór de migratie, zonder tijdstip
 * of actor.
 */
interface GeschiedenisKolommen {
  id: Generated<string>;
  tijdstip: Date | null;
  soort: 'beginstand' | 'toevoegen' | 'wijzigen' | 'verwijderen';
  actor: string | null;
  /** `medewerker` (de beheerder, via de beheerroutes) of `beheer` (de beheerrol). */
  actortype: 'medewerker' | 'beheer' | null;
}

export interface TeamGeschiedenisTabel extends GeschiedenisKolommen {
  team: string;
  /** De naam erna; null bij verwijderen. */
  naam: string | null;
}

export interface TeamlidGeschiedenisTabel extends GeschiedenisKolommen {
  team: string;
  medewerker: string;
  rol: string;
}

/** Wanneer de inrichting voor het laatst veranderde, per tabel en bij de instelling per veld (AUD-014; migratie 0078). Alleen lezen. */
export interface InrichtingLaatstGewijzigdView {
  tabel: ColumnType<string, never, never>;
  veld: ColumnType<string | null, never, never>;
  tijdstip: ColumnType<Date, never, never>;
}

/** Wat het beheer van de geschiedenis van een team leest (migratie 0077); een view, zonder `beginstand`. */
export interface TeamwijzigingView {
  id: ColumnType<string, never, never>;
  team: ColumnType<string, never, never>;
  tijdstip: ColumnType<Date, never, never>;
  actor: ColumnType<string, never, never>;
  actortype: ColumnType<string, never, never>;
  soort: ColumnType<string, never, never>;
  /** Bij een team dat werd aangemaakt of een andere naam kreeg. */
  naam: ColumnType<string | null, never, never>;
  /** De naam ervoor; alleen bij een andere naam. */
  naam_oud: ColumnType<string | null, never, never>;
  /** Bij een lidmaatschap: van wie, en met welke rol. */
  medewerker: ColumnType<string | null, never, never>;
  rol: ColumnType<string | null, never, never>;
  /** De volgorde binnen één transactie: eerst de bron, dan het nummer. */
  bron: ColumnType<number, never, never>;
  nummer: ColumnType<string, never, never>;
}

export interface MedewerkerGeschiedenisTabel extends GeschiedenisKolommen {
  medewerker: string;
  /** De naam erna; null bij verwijderen. Een persoonsgegeven van de medewerker (BE-I2). */
  weergavenaam: string | null;
}

/**
 * Elke wijziging in de inrichting van een gemeente, met de rij ervoor en erna (migratie 0065, ADR-0051, R-050). Alleen de trigger schrijft hier;
 * geen rol heeft er rechten op.
 */
export interface InrichtingGeschiedenisTabel extends GeschiedenisKolommen {
  tabel: string;
  /** De sleutel van de rij, delen gescheiden door `/`; bij `gemeente_instelling` de naam van de tabel. */
  object: string;
  oud: Record<string, unknown> | null;
  nieuw: Record<string, unknown> | null;
}

/**
 * Een bedrag of percentage van Inkomen, met een begin, een einde en een bron (migratie 0088, ADR-0048). Groeit alleen: de laatst geregistreerde rij
 * voor een dag telt. Alleen de beheerrol schrijft, alleen `inkomen_<gemeente>` leest.
 */
export interface ParameterTabel {
  /** Een getal van de database; pg levert bigint als string. */
  id: ColumnType<string, never, never>;
  naam: ColumnType<string, string, never>;
  niveau: ColumnType<string, string, never>;
  eenheid: ColumnType<string, string, never>;
  waarde: ColumnType<number, number, never>;
  /** In deze periode is er geen waarde meer (R-080, migratie 0124); `waarde` is dan 0. */
  vervalt: ColumnType<boolean, boolean | undefined, never>;
  /** JJJJ-MM-DD */
  geldt_van: ColumnType<string, string, never>;
  /** De laatste dag waarop de rij geldt; JJJJ-MM-DD. */
  geldt_tot_en_met: ColumnType<string, string, never>;
  bron: ColumnType<string, string, never>;
  geregistreerd_op: ColumnType<Date, never, never>;
  /** Het goedgekeurde voorstel waarmee de rij kwam, of null (R-080). */
  voorstel: ColumnType<string | null, string | undefined, never>;
}

/**
 * Een aanvraag bijzondere bijstand (R-060 van inkomen; migratie 0089). Alleen `inkomen_<gemeente>` leest en voegt toe (ADR-0050); de vernietiger
 * leest alleen de persoon.
 */
export interface InkomensaanvraagTabel {
  id: ColumnType<string, string, never>;
  /** Het nummer voor mensen (R-051 van wmo-melding). De database geeft het; het geeft nooit toegang. */
  zaaknummer: ColumnType<string, string | undefined, never>;
  team: string;
  /** portaal | post | balie (migratie 0137) */
  weg: ColumnType<string, string, never>;
  /** eigen bijdrage rechtsbijstand */
  kostensoort: ColumnType<string, string, never>;
  /** Uit het portaal het tijdstip van ontvangst; op papier het tijdstip van invoeren. */
  ontvangen_op: ColumnType<Date, string, never>;
  /** Kalenderdatum JJJJ-MM-DD in Nederlandse tijd; dag 0 van de beslistermijn (R-061). */
  datum_van_ontvangst: ColumnType<string, string, never>;
  persoon: ColumnType<string, string, never>;
  koppelgrond: ColumnType<string, string, never>;
  koppelherkomst: ColumnType<string, string, never>;
  /** Waarom de aanvraag buiten de route valt (R-062); leeg als ze past. */
  buiten_de_route: ColumnType<string[], string[], never>;
  /** Wanneer de inwoner instemde met berichten via het portaal (B-007 art. 2:8); null als niet. */
  instemming_portaal_op: ColumnType<Date | null, string | null, never>;
  /** De sleutel van de inzending uit het portaal (ADR-0046); uniek, of null. */
  inzending: ColumnType<string | null, string | null | undefined, never>;
  /** Intern ID van de medewerker die een aanvraag op papier aannam (R-097); null uit het portaal. */
  ingevoerd_door: ColumnType<string | null, string | null | undefined, never>;
  /** Het kantoor van de advocaat die de brief stuurde. Nooit loggen: het zegt dat de inwoner een rechtszaak heeft. */
  kantoor: ColumnType<string | null, string | null | undefined, never>;
  /** Wil dat kantoor het geld zelf krijgen? Null zonder kantoor. */
  kantoor_wil_betaling: ColumnType<boolean | null, boolean | null | undefined, never>;
}

/** Een feit bij een aanvraag, met twee data (ADR-0047, optie 3A; migratie 0089). Groeit alleen; een correctie wijst aan wat ze vervangt. */
export interface InkomensfeitTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** eigen bijdrage | inkomen | vermogen | leefvorm; na een toekenning ook teruggave | toevoeging ingetrokken (migratie 0107) */
  soort: ColumnType<string, string, never>;
  /** In centen. Nooit loggen (R-072). */
  bedrag: ColumnType<number | null, number | null, never>;
  /** Alleen bij vermogen: de grens die de inwoner zag. */
  getoonde_grens: ColumnType<number | null, number | null, never>;
  leefvorm: ColumnType<string | null, string | null, never>;
  /** Alleen bij een inkomen: het gemiddelde van drie maanden vanaf `geldt_vanaf` (migratie 0093). */
  over_drie_maanden: ColumnType<boolean, boolean | undefined, never>;
  /** Alleen bij een teruggave: Raad | advocaat (migratie 0107). */
  betaald_door: ColumnType<string | null, string | null | undefined, never>;
  /** Alleen bij een teruggave: het stuk dat haar laat zien, in vrije tekst over een inwoner. Nooit loggen (R-072). */
  stuk: ColumnType<string | null, string | null | undefined, never>;
  /** Alleen bij een ingetrokken toevoeging (B-077 art. 33, 34a en 34g). */
  intrekkingsreden: ColumnType<string | null, string | null | undefined, never>;
  geldt_vanaf: ColumnType<string, string, never>;
  bekend_op: ColumnType<string, string, never>;
  vervangt: ColumnType<number | null, number | null, never>;
  /** inwoner | medewerker */
  herkomst: ColumnType<string, string, never>;
  /** Intern ID van een persoon of medewerker. */
  vastgelegd_door: ColumnType<string, string, never>;
  vastgelegd_op: ColumnType<Date, string, never>;
}

/** Een bekendgemaakte toekenning om te betalen (migratie 0100, ADR-0049). Naam en bedrag: nooit loggen (R-072). */
export interface BetaalopdrachtTabel {
  /** 32 tekens, willekeurig. */
  kenmerk: ColumnType<string, string, never>;
  aanvraag: ColumnType<string, string, never>;
  /** Het volgnummer van het besluit; zonder verwijzende sleutel. */
  besluit: ColumnType<number, number, never>;
  /** In centen. */
  bedrag: ColumnType<number, number, never>;
  naam: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  klaargezet_op: ColumnType<Date, string, never>;
  /** Het kenmerk van de opdracht die deze vervangt (migratie 0104); null bij de eerste. */
  vervangt: ColumnType<string | null, string | null | undefined, never>;
}

/** Het rekeningnummer bij een betaalopdracht; het hoogste volgnummer geldt (migratie 0100). Nooit loggen (R-072). */
export interface BetaalrekeningTabel {
  kenmerk: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  rekeningnummer: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Hoe het staat met een opdracht, voor het betaalproces (migratie 0103); een view, zonder naam, rekeningnummer en bedrag. */
export interface BetalingVoorBetalerView {
  kenmerk: ColumnType<string, never, never>;
  pogingen: ColumnType<number, never, never>;
  antwoorden: ColumnType<number, never, never>;
  standen: ColumnType<string[], never, never>;
  niet_bekend: ColumnType<boolean, never, never>;
  uitgevoerd_op: ColumnType<Date | null, never, never>;
  vrijgegeven_op: ColumnType<Date | null, never, never>;
  /** De stop waarvoor het betaalproces haar nog moet navragen (migratie 0105), of null. */
  te_vergelijken: ColumnType<string | null, never, never>;
}

/** Een opdracht die het betaalproces nu mag aanbieden (migratie 0103); een view. Nooit loggen (R-072). */
export interface BetalingOmAanTeBiedenView {
  kenmerk: ColumnType<string, never, never>;
  /** Het volgnummer van de rekening. */
  rekening: ColumnType<number, never, never>;
  rekeningnummer: ColumnType<string, never, never>;
  naam: ColumnType<string, never, never>;
  bedrag: ColumnType<number, never, never>;
}

/** Een derde persoon gaf de opdracht vrij, voor één rekening (migratie 0100). */
export interface BetaalvrijgaveTabel {
  kenmerk: ColumnType<string, string, never>;
  /** Het volgnummer van de rekening. */
  rekening: ColumnType<number, number, never>;
  actor: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Het aanbieden van een opdracht aan het financiële systeem, vastgelegd vóór het gebeurt (migratie 0102, ADR-0049). */
export interface BetaalpogingTabel {
  kenmerk: ColumnType<string, string, never>;
  nummer: ColumnType<number, number, never>;
  /** Het volgnummer van de rekening. */
  rekening: ColumnType<number, number, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat het financiële systeem antwoordde (migratie 0102). */
export interface BetaalantwoordTabel {
  kenmerk: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** De poging waar het bij hoort; null bij navragen. */
  poging: ColumnType<number | null, number | null, never>;
  /** aangenomen | uitgevoerd | geweigerd | teruggeboekt | niet bekend */
  soort: ColumnType<string, string, never>;
  /** Alleen bij geweigerd: rekeningnummer | kenmerk bekend | anders */
  reden: ColumnType<string | null, string | null, never>;
  ontvangen_op: ColumnType<Date, string, never>;
}

/** Iemand besloot de opdracht na deze poging nog een keer aan te bieden (migratie 0102). */
export interface BetaalbeslissingTabel {
  kenmerk: ColumnType<string, string, never>;
  poging: ColumnType<number, number, never>;
  actor: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De gemeente betaalde een geweigerde opdracht buiten het systeem (migratie 0112). */
export interface BetaalafhandelingTabel {
  kenmerk: ColumnType<string, string, never>;
  /** 'JJJJ-MM-DD'. */
  betaald_op: ColumnType<string, string, never>;
  /** Vrije tekst over een inwoner. Nooit loggen, nooit in de audit. */
  toelichting: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Het betalen staat stil na een herstel, tot er een hervatting is (migratie 0105, ADR-0049). Het herstel schrijft haar, als beheerrol. */
export interface BetaalstopTabel {
  id: ColumnType<string, string, never>;
  /** Onwaar als de database de back-up niet kende: dan weet niemand wat er na de back-up is betaald. */
  journaal_bekend: ColumnType<boolean, boolean, never>;
  /** Het laatste moment dat de back-up kent. */
  sinds: ColumnType<Date | null, string | null, never>;
  begonnen_op: ColumnType<Date, string, never>;
  actor: ColumnType<string, string, never>;
}

/** Het betaalproces vroeg deze opdracht na, na deze stop (migratie 0105). */
export interface BetaalvergelijkingTabel {
  stop: ColumnType<string, string, never>;
  kenmerk: ColumnType<string, string, never>;
  /** gelijk | nieuwe stand | niet bekend | tegenspraak */
  uitkomst: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Iemand keek naar een betaling waarvan het besluit er niet meer is (migratie 0105). */
export interface BetalingNagegaanTabel {
  stop: ColumnType<string, string, never>;
  kenmerk: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Of een opdracht bij het besluit van nu hoort (migratie 0105); een view. */
export interface BetalingBijBesluitView {
  kenmerk: ColumnType<string, never, never>;
  bij_besluit: ColumnType<boolean, never, never>;
  /** Ze hoort er niet bij, en het geld kan wel bij de inwoner zijn. */
  zonder_besluit: ColumnType<boolean, never, never>;
}

/** Iemand zette het betalen weer aan (migratie 0105). */
export interface BetaalhervattingTabel {
  stop: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Het betaalproces las bij deze stop welke opdrachten het financiële systeem sinds de back-up ontving (migratie 0106, ADR-0049). */
export interface BetaallijstTabel {
  stop: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een opdracht in die lijst die deze database niet kende (migratie 0106). Nooit loggen (R-072). */
export interface GevondenBetalingTabel {
  kenmerk: ColumnType<string, string, never>;
  stop: ColumnType<string, string, never>;
  naam: ColumnType<string, string, never>;
  rekeningnummer: ColumnType<string, string, never>;
  /** In centen. */
  bedrag: ColumnType<number, number, never>;
  /** Wanneer het financiële systeem haar ontving. */
  ontvangen_op: ColumnType<Date, string, never>;
  /** Alle standen tot het lezen, op volgorde. */
  standen: ColumnType<string[], string[], never>;
  reden: ColumnType<string | null, string | null, never>;
}

/** Van welke aanvraag een gevonden betaling is, of null als die er niet meer is (migratie 0106). */
export interface GevondenBetalingUitkomstTabel {
  kenmerk: ColumnType<string, string, never>;
  aanvraag: ColumnType<string | null, string | null, never>;
  actor: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een gevonden betaling die niet bij een aanvraag staat, terwijl het geld bij de inwoner kan zijn (migratie 0106); een view. */
export interface BetalingZonderAanvraagView {
  kenmerk: ColumnType<string, never, never>;
  rekeningnummer: ColumnType<string, never, never>;
}

/** De stops waarbij het betaalproces de lijst nog moet lezen (migratie 0106); een view. */
export interface BetaallijstTeLezenView {
  stop: ColumnType<string, never, never>;
  sinds: ColumnType<Date | null, never, never>;
}

/** Elk kenmerk dat deze database kent (migratie 0106); een view voor het betaalproces. */
export interface BekendBetaalkenmerkView {
  kenmerk: ColumnType<string, never, never>;
}

/** Het rekeningnummer bij een aanvraag; het hoogste volgnummer geldt (migratie 0089). Nooit loggen (R-072). */
export interface InkomensrekeningTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  rekeningnummer: ColumnType<string, string, never>;
  /** inwoner | medewerker */
  herkomst: ColumnType<string, string, never>;
  vastgelegd_door: ColumnType<string, string, never>;
  vastgelegd_op: ColumnType<Date, string, never>;
}

/** Wat er bij een document van Inkomen hoort; de inhoud staat in de bucket van Inkomen (ADR-0050, optie 3A; migratie 0090). */
export interface InkomensdocumentTabel {
  id: ColumnType<string, string, never>;
  aanvraag: ColumnType<string, string, never>;
  /** besluit van de Raad | bewijs van inkomen | nota van de advocaat | bewijs van teruggave */
  soort: ColumnType<string, string, never>;
  mediatype: ColumnType<string, string, never>;
  grootte: ColumnType<number, number, never>;
  sha256: ColumnType<string, string, never>;
  objectsleutel: ColumnType<string, string, never>;
  objectversie: ColumnType<string, string, never>;
  /** inwoner | medewerker */
  herkomst: ColumnType<string, string, never>;
  /** Intern ID van een persoon of medewerker. */
  toegevoegd_door: ColumnType<string, string, never>;
  toegevoegd_op: ColumnType<Date, string, never>;
  /** De sleutel van de inzending uit het portaal (ADR-0046); uniek, of null. */
  inzending: ColumnType<string | null, string | null | undefined, never>;
}

/** Een bericht van Inkomen in het portaal, voor wie de aanvraag deed (migratie 0091); alleen toevoegen. */
export interface InkomensberichtTabel {
  id: ColumnType<string, string, never>;
  aanvraag: ColumnType<string, string, never>;
  /** ontvangstbevestiging | aanvulling gevraagd | besluit */
  soort: ColumnType<string, string, never>;
  /** Welk besluit in de reeks; alleen bij de soort besluit (migratie 0099). */
  besluit: ColumnType<number | null, number | null | undefined, never>;
  /** De momentopname, als JSON; nooit loggen. */
  inhoud: ColumnType<unknown, string, never>;
  /** De datum die de mail noemt. */
  datum: ColumnType<string, string, never>;
  toegankelijk_op: ColumnType<Date, string, never>;
}

/** Hoe en wanneer een besluit is bekendgemaakt (R-068 van inkomen; migratie 0099). Alleen toevoegen. */
export interface InkomensbekendmakingTabel {
  aanvraag: ColumnType<string, string, never>;
  /** Het volgnummer van het besluit. */
  volgnummer: ColumnType<number, number, never>;
  /** portaal | post */
  kanaal: ColumnType<string, string, never>;
  /** Per post de dag van verzending. */
  bekendgemaakt_op: ColumnType<string, string, never>;
  bezwaar_tot: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een andere dag van verzending in de plaats van de vorige (R-068 van inkomen; migratie 0115). Alleen toevoegen. */
export interface InkomensbekendmakingVerbeteringTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** 1 bij de eerste verbetering. */
  nummer: ColumnType<number, number, never>;
  bekendgemaakt_op: ColumnType<string, string, never>;
  bezwaar_tot: ColumnType<string, string, never>;
  /** Vrije tekst van de consulent; nooit naar de inwoner, een log of de audit. */
  reden: ColumnType<string, string, never>;
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De bekendmaking zoals ze nu geldt: na de laatste verbetering (migratie 0115). Alleen lezen. */
export interface GeldendeInkomensbekendmakingView {
  aanvraag: ColumnType<string, never, never>;
  volgnummer: ColumnType<number, never, never>;
  kanaal: ColumnType<string, never, never>;
  bekendgemaakt_op: ColumnType<string, never, never>;
  bezwaar_tot: ColumnType<string, never, never>;
}

/** De inwoner stemde later alsnog in met berichten via het portaal (R-060 van inkomen; migratie 0099). Alleen toevoegen. */
export interface InkomensinstemmingTabel {
  aanvraag: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de kennisgever leest van een bericht van Inkomen dat nog niet is afgehandeld (migratie 0091); een view. */
export interface InkomensberichtVoorKennisgevingView {
  id: ColumnType<string, never, never>;
  persoon: ColumnType<string, never, never>;
  soort: ColumnType<string, never, never>;
  datum: ColumnType<string, never, never>;
  toegankelijk_op: ColumnType<Date, never, never>;
}

/** Wie een aanvraag bijzondere bijstand kreeg (R-072 van inkomen; migratie 0092). Het hoogste nummer geldt nu. Alleen toevoegen. */
export interface InkomenstoewijzingTabel {
  aanvraag: ColumnType<string, string, never>;
  nummer: ColumnType<number, number, never>;
  /** Intern ID van de inkomensconsulent, geen naam. */
  consulent: ColumnType<string, string, never>;
  /** Null als er niemand was van wie de aanvraag wegging; anders verplicht, uit een vaste lijst. */
  reden: ColumnType<string | null, string | null, never>;
  toelichting: ColumnType<string | null, string | null, never>;
  /** Intern ID van de inkomensteamleider. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De consulent pakte precies deze toewijzing op (R-072 van inkomen; migratie 0092). Alleen toevoegen. */
export interface InkomensoppakkingTabel {
  aanvraag: ColumnType<string, string, never>;
  nummer: ColumnType<number, number, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de consulent uit het besluit van de Raad overnam, bij het feit met de eigen bijdrage (R-060; migratie 0093). Alleen toevoegen. */
export interface InkomensraadsbesluitTabel {
  aanvraag: ColumnType<string, string, never>;
  /** Het volgnummer van het feit. */
  volgnummer: ColumnType<number, number, never>;
  soort: ColumnType<string, never, never>;
  datum: ColumnType<string, string, never>;
  /** Nooit loggen (R-072). */
  kenmerk: ColumnType<string, string, never>;
  /** gewone toevoeging | eenvoudig rechtskundig advies */
  toevoeging: ColumnType<string, string, never>;
  verlaging: ColumnType<boolean, boolean, never>;
  ontvangen_door_advocaat: ColumnType<string | null, string | null, never>;
}

/** Een melding van vóór de aanvraag (R-060; migratie 0093). Het hoogste volgnummer geldt. Alleen toevoegen. */
export interface InkomensmeldingTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  gemeld_op: ColumnType<string, string, never>;
  reden: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de consulent met een feit van na de toekenning deed (migratie 0107, R-070); hoogstens één per feit. */
export interface InkomensafhandelingTabel {
  aanvraag: ColumnType<string, string, never>;
  /** Het volgnummer van het feit. */
  feit: ColumnType<number, number, never>;
  /** Vrije tekst over een inwoner. Nooit loggen (R-072). */
  toelichting: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een stuk van na het besluit dat de consulent beoordeelde (migratie 0116); alleen toevoegen, hoogstens één keer per stuk. */
export interface InkomensstukafhandelingTabel {
  aanvraag: ColumnType<string, string, never>;
  document: ColumnType<string, string, never>;
  /** Vrije tekst over een inwoner, of null als het stuk een feit gaf. Nooit loggen (R-072). */
  toelichting: ColumnType<string | null, string | null, never>;
  /** Het volgnummer van het feit dat het stuk gaf, of null. */
  feit: ColumnType<number | null, number | null, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De consulent sloot het dossier (migratie 0109, R-071). Een dossier dat weer open ging, sluit met een eigen rij. */
export interface InkomenssluitingTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** Het laatste feit bij het sluiten; null als er op papier niets was opgegeven (R-097). */
  feit: ColumnType<number | null, number | null, never>;
  /** Het kenmerk van de laatste betaalopdracht bij het sluiten; null als er niets te betalen was. */
  betaling: ColumnType<string | null, string | null, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De dossiers die nu dicht zijn (migratie 0109): er kwam na de laatste sluiting niets bij. Een view. */
export interface GeslotenInkomensdossierView {
  aanvraag: ColumnType<string, never, never>;
  gesloten_op: ColumnType<Date, never, never>;
}

/** Wat de inkomensteamleider over een gesloten dossier op de vernietigingslijst besloot (migratie 0113, R-073). Het laatste telt. */
export interface InkomensvernietigingsoordeelTabel {
  volgnummer: ColumnType<string, never, never>;
  /** Zonder verwijzende sleutel: het oordeel blijft staan als het dossier weg is. */
  aanvraag: ColumnType<string, string, never>;
  /** akkoord | uitzondering */
  oordeel: ColumnType<string, string, never>;
  /** Welke sluiting de teamleider beoordeelde: haar tijdstip. */
  gesloten_op: ColumnType<Date, string, never>;
  /** De teamleider ging na dat er geen bezwaar of beroep loopt; bij elk akkoord. */
  geen_bezwaar: ColumnType<boolean, boolean, never>;
  /** Alleen bij een uitzondering; vrije tekst, hoogstens 500 tekens. */
  reden: ColumnType<string | null, string | null, never>;
  /** Alleen bij een uitzondering: tot en met deze dag staat het dossier niet op de lijst. */
  einddatum: ColumnType<string | null, string | null, never>;
  /** Intern ID van de inkomensteamleider. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Waar de consulent om vroeg (migratie 0095, R-063); hoogstens één per aanvraag. */
export interface InkomensaanvullingTabel {
  aanvraag: ColumnType<string, string, never>;
  /** Uit dezelfde lijst als `inkomensdocument.soort`. */
  stukken: ColumnType<string[], string[], never>;
  gevraagd_op: ColumnType<string, string, never>;
  /** De laatste dag om aan te vullen. */
  uiterlijk: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een gevraagd stuk dat niet via het portaal kwam (migratie 0095). */
export interface InkomensontvangstTabel {
  aanvraag: ColumnType<string, string, never>;
  soort: ColumnType<string, string, never>;
  ontvangen_op: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een opgeslagen versie van een besluit in voorbereiding (R-068; migratie 0096). De hoogste geldt. Vrije tekst over een inwoner: nooit loggen. */
export interface InkomensbesluitconceptTabel {
  aanvraag: ColumnType<string, string, never>;
  /** Welk besluit in de reeks bij de aanvraag (ADR-0047). */
  volgnummer: ColumnType<number, number, never>;
  versie: ColumnType<number, number, never>;
  /** toekenning | afwijzing | niet behandelen, en vanaf nummer 2: terugvordering | afzien van terugvordering */
  soort: ColumnType<string, string, never>;
  /** In centen; alleen bij een toekenning of een terugvordering. */
  bedrag: ColumnType<number | null, number | null, never>;
  /** Alleen bij een afwijzing: kosten | noodzaak | omstandigheden | te laat | draagkracht | drempelbedrag */
  grond: ColumnType<string | null, string | null, never>;
  /** Alleen bij niet behandelen: de gevraagde stukken die er niet zijn. */
  stukken: ColumnType<string[] | null, string[] | null | undefined, never>;
  /** Vanaf nummer 2: het meeste dat toen terug te vorderen was, in centen (R-070). */
  hoogstens: ColumnType<number | null, number | null | undefined, never>;
  /** De versie van de beoordeling; null bij niet behandelen als er nog niets was beoordeeld, en altijd vanaf nummer 2. */
  beoordeling: ColumnType<number | null, number | null, never>;
  /** Het volgnummer van de berekening; null als er niets te rekenen was. */
  berekening: ColumnType<number | null, number | null, never>;
  /** Het laatste feit dat er toen was; null bij niet behandelen als er op papier niets was opgegeven (R-097). */
  feit: ColumnType<number | null, number | null, never>;
  weigert_om_drempel: ColumnType<boolean | null, boolean | null, never>;
  /** Waarom de gemeente van haar beleid afwijkt; dan is `bedrag` hoger dan berekend. */
  afwijking_reden: ColumnType<string | null, string | null, never>;
  motivering: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een vastgesteld besluit over bijzondere bijstand (R-068; migratie 0097). Het verandert nooit. */
export interface InkomensbesluitTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** Het nummer van het vorige besluit; null bij het eerste. */
  vorig: ColumnType<number | null, number | null, never>;
  /** De aangeboden versie van het concept. */
  versie: ColumnType<number, number, never>;
  /** toekenning | afwijzing | niet behandelen | niet behandelen */
  soort: ColumnType<string, string, never>;
  /** In centen; alleen bij een toekenning. */
  bedrag: ColumnType<number | null, number | null, never>;
  /** Staat in de brief; uit `inkomensbesluitkenmerk_reeks`. */
  kenmerk: ColumnType<string, string, never>;
  /** De dag van vaststellen in Nederlandse tijd. */
  dagtekening: ColumnType<string, string, never>;
  /** De momentopname, als JSON; nooit loggen. */
  tekst: ColumnType<unknown, string, never>;
  /** Intern ID van de inkomensbesluitvormer. */
  vastgesteld_door: ColumnType<string, string, never>;
  vastgesteld_op: ColumnType<Date, string, never>;
  /** De commit van het image, of `onbekend`. */
  programmaversie: ColumnType<string, string, never>;
  rol: ColumnType<string, string, never>;
}

/** Een aangeboden versie die de besluitvormer terugstuurde (migratie 0097). De reden is vrije tekst over een inwoner: nooit loggen. */
export interface InkomensterugsturingTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  versie: ColumnType<number, number, never>;
  reden: ColumnType<string, string, never>;
  /** Intern ID van de inkomensbesluitvormer. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een periode waarvoor de draagkracht van een inwoner vaststaat (R-065; migratie 0098). */
export interface DraagkrachtperiodeTabel {
  persoon: ColumnType<string, string, never>;
  vanaf: ColumnType<string, string, never>;
  /** De laatste dag. */
  tot_en_met: ColumnType<string, string, never>;
  /** In centen: wat vernietigde dossiers verbruikten (R-073; migratie 0114). Nooit loggen. */
  verbruikt_door_vernietigde: ColumnType<number, number | undefined, never>;
}

/** Hoeveel draagkracht; een volgende vaststelling is altijd lager (migratie 0098). Bedrag en reden nooit loggen. */
export interface DraagkrachtvaststellingTabel {
  persoon: ColumnType<string, string, never>;
  vanaf: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** In centen. */
  bedrag: ColumnType<number, number, never>;
  /** Waarom ze omlaag ging; null bij de eerste. */
  reden: ColumnType<string | null, string | null, never>;
  /** De berekening waar ze uit komt. Deze twee, de actor en het tijdstip zijn null als dat dossier is vernietigd (migratie 0114). */
  aanvraag: ColumnType<string | null, string, never>;
  berekening: ColumnType<number | null, number, never>;
  /** Intern ID van de inkomensbesluitvormer. */
  actor: ColumnType<string | null, string, never>;
  tijdstip: ColumnType<Date | null, string, never>;
}

/** Wat een vastgesteld besluit van de draagkracht verbruikte (migratie 0098). Bedrag en herkomst nooit loggen. */
export interface DraagkrachtverbruikTabel {
  aanvraag: ColumnType<string, string, never>;
  /** Het volgnummer van het besluit. */
  besluit: ColumnType<number, number, never>;
  /** 0 voor de kosten van de aanvraag zelf; vanaf 1 andere bijzondere kosten. */
  nummer: ColumnType<number, number, never>;
  persoon: ColumnType<string, string, never>;
  vanaf: ColumnType<string, string, never>;
  /** In centen. */
  bedrag: ColumnType<number, number, never>;
  /** Waar andere kosten uit blijken; null bij nummer 0. */
  herkomst: ColumnType<string | null, string | null, never>;
}

/** Waarmee een berekening binnen een lopende periode rekende (migratie 0098). */
export interface InkomensberekeningDraagkrachtTabel {
  aanvraag: ColumnType<string, string, never>;
  berekening: ColumnType<number, number, never>;
  persoon: ColumnType<string, string, never>;
  vanaf: ColumnType<string, string, never>;
  /** Het volgnummer van de vaststelling die toen gold. */
  vaststelling: ColumnType<number, number, never>;
  /** Het eerdere verbruik, in centen. */
  verbruikt: ColumnType<number, number, never>;
  /** Waarom de inwoner om een lagere draagkracht vroeg, of null. */
  verlaging: ColumnType<string | null, string | null, never>;
}

/** Een versie die ter vaststelling is aangeboden, met wie er toen namens de gemeente ondertekende (migratie 0096). */
export interface InkomensaanbiedingTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  versie: ColumnType<number, number, never>;
  functie: ColumnType<string, string, never>;
  mandaatbesluit: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De beoordeling (R-063; migratie 0093). Elke versie is een rij; de hoogste geldt. Vrije tekst over een inwoner: nooit loggen. */
export interface InkomensbeoordelingTabel {
  aanvraag: ColumnType<string, string, never>;
  versie: ColumnType<number, number, never>;
  /** ja | nee, of null zolang er geen antwoord is; zo ook de andere drie. */
  kosten: ColumnType<string | null, string | null, never>;
  kosten_toelichting: ColumnType<string, string, never>;
  noodzaak: ColumnType<string | null, string | null, never>;
  noodzaak_toelichting: ColumnType<string, string, never>;
  omstandigheden: ColumnType<string | null, string | null, never>;
  omstandigheden_toelichting: ColumnType<string, string, never>;
  uitzondering: ColumnType<string | null, string | null, never>;
  uitzondering_toelichting: ColumnType<string, string, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een vastgelegde berekening (R-067; migratie 0094, ADR-0048). Alleen toevoegen. Bedragen en herkomst: nooit loggen (R-072). */
export interface InkomensberekeningTabel {
  aanvraag: ColumnType<string, string, never>;
  volgnummer: ColumnType<number, number, never>;
  /** De versie van de rekenregels, zoals "2027-01-01, uitgave 1". */
  regels: ColumnType<string, string, never>;
  eerdere_kosten: ColumnType<number | null, number | null, never>;
  eerdere_kosten_herkomst: ColumnType<string | null, string | null, never>;
  uit_vermogen: ColumnType<number, number, never>;
  /** pg levert bigint als string. */
  vrijgesteld_inkomen_tienduizendsten: ColumnType<string, number, never>;
  inkomen_daarboven_tienduizendsten: ColumnType<string, number, never>;
  uit_inkomen_voor_afronden: ColumnType<string, string, never>;
  uit_inkomen: ColumnType<number, number, never>;
  draagkracht: ColumnType<number, number, never>;
  draagkracht_nog_over: ColumnType<number, number, never>;
  zelf_te_dragen: ColumnType<number, number, never>;
  bijstand: ColumnType<number, number, never>;
  /** niet toegepast | erboven | weigeren kan */
  drempel: ColumnType<string, string, never>;
  drempelbedrag: ColumnType<number | null, number | null, never>;
  /** Intern ID van de inkomensconsulent. */
  actor: ColumnType<string, string, never>;
  tijdstip: ColumnType<Date, string, never>;
}

/** De feiten waar een berekening op rust. */
export interface InkomensberekeningFeitTabel {
  aanvraag: ColumnType<string, string, never>;
  berekening: ColumnType<number, number, never>;
  feit: ColumnType<number, number, never>;
}

/** De parameterrijen waar een berekening op rust. */
export interface InkomensberekeningParameterTabel {
  aanvraag: ColumnType<string, string, never>;
  berekening: ColumnType<number, number, never>;
  parameter: ColumnType<string, string, never>;
}

/** Andere bijzondere kosten die al uit de draagkracht zijn betaald, zoals de consulent ze opgaf (R-065). */
export interface InkomensberekeningAndereKostenTabel {
  aanvraag: ColumnType<string, string, never>;
  berekening: ColumnType<number, number, never>;
  nummer: ColumnType<number, number, never>;
  bedrag: ColumnType<number, number, never>;
  herkomst: ColumnType<string, string, never>;
}

/** Bij welke consulent van welk team van Inkomen nog werk ligt (migratie 0092); een view, voor het teambeheer. */
export interface InkomenOpenWerkView {
  team: ColumnType<string, never, never>;
  consulent: ColumnType<string, never, never>;
}

/** Append-only; de app-rol heeft alleen SELECT en INSERT (ADR-0012). */
export interface AuditTabel {
  /** bigserial; pg levert bigint als string. */
  id: Generated<string>;
  tijdstip: Generated<Date>;
  gemeente: string;
  actor: string;
  /**
   * medewerker | persoon | systeem | beheer | inlog (ADR-0025; inlog sinds migratie 0019); zonder waarde beheer, voor
   * de beheerscripts.
   */
  actortype: ColumnType<string, string | undefined, never>;
  handeling: string;
  objecttype: string;
  object_id: string;
  doel: string;
  /** Het interne ID van het kind voor wie een ouder handelde; anders null (ADR-0043, migratie 0043). */
  namens: ColumnType<string | null, string | undefined, never>;
}

/** Verdeelregel met een versie per team; alleen-lezen voor de app-rol (ADR-0027). */
export interface VerdeelregelTabel {
  id: string;
  versie: number;
  team: string;
  /** caseload | geen; `wijk` staat alleen nog in oude versies (migratie 0126). */
  soort: string;
  /** De ingangsdag, JJJJ-MM-DD (migratie 0120); null geldt vanaf het begin. Per dag telt de hoogste versie. */
  geldt_van: ColumnType<string | null, string | null | undefined, never>;
  /** Deze versie haalt weg wat er op `geldt_van` zou ingaan. */
  ingetrokken: ColumnType<boolean, boolean | undefined, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** Wat er aan de verdeelregels is vastgelegd, met wie en wanneer (migratie 0120). Alleen voor het beheer. */
export interface VerdeelregelWijzigingView {
  id: ColumnType<string, never, never>;
  /** Null bij wat er al stond toen de geschiedenis begon. */
  tijdstip: ColumnType<Date | null, never, never>;
  actor: ColumnType<string | null, never, never>;
  actortype: ColumnType<string | null, never, never>;
  /** beginstand | toevoegen | wijzigen | verwijderen */
  soort: ColumnType<string, never, never>;
  team: ColumnType<string, never, never>;
  /** wijk | caseload | geen */
  verdeling: ColumnType<string, never, never>;
  geldt_van: ColumnType<string | null, never, never>;
  ingetrokken: ColumnType<boolean, never, never>;
}

/** Hoeveel nieuwe meldingen er per team zonder consulent liggen (migratie 0120); geen zaken. Alleen voor het beheer. */
export interface OnverdeeldeMeldingView {
  team: ColumnType<string, never, never>;
  /** Een regel die op aantal zaken verdeelt, wijst deze toe. */
  te_verdelen: ColumnType<number, never, never>;
  /** Deze wijst de teamleider zelf toe. */
  voor_teamleider: ColumnType<number, never, never>;
}

/** Bij een regel op wijk: welke consulent bij welke wijk hoort; alleen-lezen voor de app-rol. */
export interface VerdeelregelWijkTabel {
  regel: string;
  versie: number;
  wijkcode: string;
  consulent: string;
}

/** Afwezigheid van een medewerker; de teamleider legt haar vast (ADR-0027, aanvulling 2026-12-25; migratie 0076). */
export interface AfwezigheidTabel {
  id: Generated<string>;
  medewerker: string;
  /** Kalenderdatum JJJJ-MM-DD. */
  van: string;
  /** Kalenderdatum JJJJ-MM-DD, tot en met; null als de einddatum nog niet bekend is. */
  tot_en_met: string | null;
}

/** Geschiedenis van toewijzingen; de app-rol voegt alleen toe (ADR-0027). */
export interface ToewijzingTabel {
  id: Generated<string>;
  melding: string;
  /** null als de verdeelregel niemand vond, en bij `ander team`. */
  consulent: string | null;
  tijdstip: ColumnType<Date, string, never>;
  /** verdeelregel | herverdelen | overdragen | ander team, met een check in de database. */
  soort: string;
  verdeelregel: string | null;
  verdeelregel_versie: number | null;
  /** wijk onbekend | niemand beschikbaar, als de verdeelregel niemand vond. */
  geen_consulent_reden: string | null;
  /** De reden van de teamleider bij herverdelen en overdragen (stap 3b), ook aan een ander team. */
  reden: string | null;
  toelichting: string | null;
  actor: string;
  /** Alleen bij `ander team` (migratie 0075): van welk team en naar welk. */
  van_team: ColumnType<string | null, string | undefined, never>;
  naar_team: ColumnType<string | null, string | undefined, never>;
}

/** Signaal voor de teamleiders van een team; zonder inhoud van de melding (ADR-0027, GC-041). */
export interface SignaalTabel {
  id: Generated<string>;
  melding: string;
  team: string;
  /** wijk onbekend | niemand beschikbaar, met een check in de database. */
  reden: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Instemming met berichten via het portaal (B-007 art. 2:8; ADR-0028); alleen toevoegen. */
export interface InstemmingPortaalTabel {
  id: Generated<string>;
  persoon: string;
  tijdstip: ColumnType<Date, string, never>;
  /** melden in het portaal of aanvragen in het portaal (migratie 0040), met een check in de database. */
  herkomst: string;
}

/** De reactie van de cliënt op een verstrekte versie (R-015; ADR-0029); alleen toevoegen, de laatste telt. */
export interface ReactieTabel {
  id: Generated<string>;
  verslag: string;
  versie: number;
  persoon: string;
  tijdstip: ColumnType<Date, string, never>;
  /** klopt | klopt niet */
  over_verslag: string;
  /** eens | niet eens | niet opgegeven */
  over_oplossing: string;
  /** wil aanvragen | ziet af | niet opgegeven */
  over_aanvraag: string;
}

/** Een correctieverzoek van de cliënt bij een verstrekte versie (R-017; ADR-0029). De tekst nooit loggen. */
export interface CorrectieverzoekTabel {
  id: string;
  verslag: string;
  versie: number;
  persoon: string;
  tekst: string;
  ingediend_op: ColumnType<Date, string, never>;
  /** De sleutel van de inzending (ADR-0046; migratie 0063); uniek, of null. */
  inzending: ColumnType<string | null, string | null | undefined, never>;
}

/** De uitkomst van een correctieverzoek, één per verzoek (R-017; ADR-0029). */
export interface CorrectieafhandelingTabel {
  correctieverzoek: string;
  verslag: string;
  /** verwerkt | niet overgenomen */
  uitkomst: string;
  /** Bij verwerkt: de nieuwe versie. */
  nieuwe_versie: number | null;
  /** Bij niet overgenomen: de uitleg van de consulent. */
  uitleg: string | null;
  afgehandeld_door: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een document bij een melding (R-018; ADR-0030); de inhoud staat in de objectopslag. Alleen toevoegen. */
export interface DocumentTabel {
  id: string;
  melding: string;
  /** medisch advies | offerte | persoonlijk plan | overig */
  soort: string;
  /** inwoner | consulent | externe partij */
  herkomst: string;
  /** Korte vrije tekst; kan persoonsgegevens bevatten. Nooit loggen. */
  onderwerp: string;
  mediatype: string;
  grootte: number;
  sha256: string;
  objectsleutel: string;
  objectversie: string;
  /** Intern ID van de consulent. */
  toegevoegd_door: string;
  toegevoegd_op: ColumnType<Date, string, never>;
  /** De sleutel van de inzending (ADR-0046; migratie 0063); uniek, of null. */
  inzending: ColumnType<string | null, string | null | undefined, never>;
}

/** Vrijgegeven aan de inwoner (R-018), één per document; alleen toevoegen. */
export interface DocumentvrijgaveTabel {
  document: string;
  vrijgegeven_door: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een contactmoment (R-019): geen melding, geen termijn, geen vrije tekst. Alleen toevoegen. */
export interface ContactmomentTabel {
  id: string;
  /** telefoon | balie | e-mail */
  kanaal: string;
  /** algemene voorziening */
  onderwerp: string;
  tijdstip: ColumnType<Date, string, never>;
  /** Alleen een persoon die de gemeente al kent; anders null (anoniem). */
  persoon: string | null;
  /** Intern ID van de consulent. */
  vastgelegd_door: string;
}

/** Een contactmoment dat achteraf al een melding was (GC-034); één keer. */
export interface ContactmomentmeldingTabel {
  contactmoment: string;
  melding: string;
  geregistreerd_door: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een bericht in het portaal (R-021; ADR-0031): een momentopname zoals het toegankelijk werd. Alleen toevoegen. */
export interface BerichtTabel {
  id: string;
  persoon: string;
  /** Null bij een bericht dat bij geen melding hoort (sinds migratie 0021). */
  melding: string | null;
  /**
   * ontvangstbevestiging, voorkeur opnieuw instellen, verslag (sinds migratie 0025) of ontvangstbevestiging aanvraag
   * (sinds migratie 0030) of beschikking (sinds migratie 0031)
   */
  soort: string;
  /** De momentopname, als JSON; geen vrije tekst van de inwoner. */
  inhoud: ColumnType<unknown, string, never>;
  toegankelijk_op: ColumnType<Date, string, never>;
  /**
   * Kalenderdatum JJJJ-MM-DD uit de momentopname: het einde van het onderzoek en van de plangelegenheid, alleen bij
   * een ontvangstbevestiging (sinds migratie 0024). De kennisgever leest deze en de soort, niet de inhoud.
   */
  onderzoek_tot: ColumnType<string | null, string | null | undefined, never>;
  plan_tot: ColumnType<string | null, string | null | undefined, never>;
  /**
   * Alleen bij soort `verslag` (sinds migratie 0025): de verstrekte versie waarnaar het bericht verwijst, met een
   * foreign key naar `verslagversie`. De kennisgever leest alleen `versie`, niet `verslag` (KG2).
   */
  verslag: ColumnType<string | null, string | null | undefined, never>;
  versie: ColumnType<number | null, number | null | undefined, never>;
  /**
   * Alleen bij soort `ontvangstbevestiging aanvraag` (sinds migratie 0030): het einde van de beslistermijn uit de
   * momentopname, JJJJ-MM-DD. De kennisgever leest deze datum, niet de inhoud.
   */
  beslissing_tot: ColumnType<string | null, string | null | undefined, never>;
  /**
   * Alleen bij soort `beschikking` (sinds migratie 0031): de laatste dag van de bezwaartermijn uit de momentopname,
   * JJJJ-MM-DD. De kennisgever leest deze datum, niet de inhoud.
   */
  bezwaar_tot: ColumnType<string | null, string | null | undefined, never>;
  /** Alleen bij de soorten `reactie gevraagd` (sinds migratie 0130) en `aanvulling gevraagd` (0133): de laatste dag, voor de kennisgeving. */
  reactie_tot: ColumnType<string | null, string | null | undefined, never>;
}

/** De voorkeur voor een kennisgeving per e-mail (B-007 art. 2:10 lid 1); de laatste rij telt. */
export interface KennisgevingvoorkeurTabel {
  id: Generated<string>;
  persoon: string;
  /** Persoonsgegeven; nooit loggen. */
  adres: string | null;
  wil_kennisgeving: boolean;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een poging van de kennisgever (ADR-0031, aanvulling B3b); alleen toevoegen. */
export interface KennisgevingverzendingTabel {
  id: Generated<string>;
  bericht: string;
  tijdstip: ColumnType<Date, string, never>;
  /** verstuurd, mislukt of niet verstuurd */
  uitkomst: string;
  /** geen adres, afgemeld, opnieuw instellen of mailserver; nooit een foutmelding of een adres. */
  reden: string | null;
  /** De voorkeur met het gebruikte adres; null als er geen was. */
  voorkeur: string | null;
}

/**
 * Na een herstel: de persoon moet de voorkeur opnieuw instellen zolang `voorkeur` (de laatste voorkeur bij het
 * herstel, of null) nog zijn laatste voorkeur is (ADR-0031, aanvulling 2026-11-14; KG9). Alleen de beheerrol
 * voegt toe.
 */
export interface KennisgevingOpnieuwInstellenTabel {
  id: Generated<string>;
  persoon: string;
  voorkeur: string | null;
  bericht: string;
  tijdstip: ColumnType<Date, string, never>;
}

/**
 * De instelling van de gemeente (ADR-0037, optie 4A; migratie 0029): precies één rij. Alleen de beheerrol schrijft, behalve welk team nieuwe zaken
 * krijgt; de app-rol leest. De controles staan sinds migratie 0122 in `controle`.
 */
export interface GemeenteInstellingTabel {
  enig: Generated<boolean>;
  /** De afzender in een bericht aan de keten, vier cijfers (R-031; migratie 0032); synthetisch. */
  gemeentecode: string | null;
  /** Het Jeugdteam waar een aanvraag jeugdhulp terechtkomt (R-037 van jeugd; migratie 0045); null als er geen is. */
  jeugdteam: ColumnType<string | null, string | null | undefined, string | null>;
  /** Het team van Inkomen waar een aanvraag bijzondere bijstand terechtkomt (migratie 0087); null als de gemeente het domein niet gebruikt. */
  inkomensteam: ColumnType<string | null, string | null | undefined, string | null>;
  /** Het team van de Wmo waar nieuwe meldingen terechtkomen (R-023; migratie 0075); nooit leeg. */
  wmo_team: ColumnType<string, string | undefined, string>;
  /** Of de gemeente telt welke schermen en formulieren gebruikt worden (R-087; migratie 0128); standaard niet. */
  gebruik_tellen: ColumnType<boolean, boolean | undefined, boolean>;
  /** Het artikel uit de verordening over eigen mogelijkheden bij jeugdhulp (R-093; migratie 0131); null: die grond kan niet. */
  jeugd_verordening_artikel: ColumnType<string | null, string | null | undefined, string | null>;
}

/** Hoe vaak iets in een week gebeurde (R-087; ADR-0054; migratie 0128): zonder medewerker, team, zaak of tijdstip. */
export interface GebruikstellerTabel {
  /** JJJJ-MM-DD, altijd een maandag. */
  week: ColumnType<string, string, never>;
  /** geopend | begonnen | opgeslagen | gestopt | tegengehouden */
  soort: ColumnType<string, string, never>;
  /** Het pad van een scherm of de naam van een formulier. */
  onderwerp: ColumnType<string, string, never>;
  /** Het onderdeel waar iemand stopte of de reden waarom opslaan niet lukte; anders leeg. */
  bij: ColumnType<string, string, never>;
  aantal: number;
}

/**
 * Wie een besluit ondertekent, per domein en met een ingangsdag (R-074; ADR-0052; migratie 0117). Groeit alleen: per domein en ingangsdag telt
 * de rij met het hoogste nummer. Lees haar met `leesOndertekening`, niet rechtstreeks.
 */
export interface OndertekeningTabel {
  /** Een getal van de database; pg levert bigint als string. */
  id: ColumnType<string, never, never>;
  /** wmo | jeugd | inkomen */
  domein: ColumnType<string, string, never>;
  /** JJJJ-MM-DD; nooit vóór de dag van vastleggen. */
  geldt_van: ColumnType<string, string | undefined, never>;
  /** De functie onder een besluit; geen naam van een medewerker. */
  functie: ColumnType<string | null, string | null | undefined, never>;
  mandaatbesluit: ColumnType<string | null, string | null | undefined, never>;
  /** Haalt weg wat er op die dag zou ingaan; dan zijn functie en mandaatbesluit leeg. */
  ingetrokken: ColumnType<boolean, boolean | undefined, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** Een ondertekening met wie haar vastlegde; bij wat er al stond, zijn tijdstip en actor leeg (migratie 0117). Alleen voor het beheer. */
export interface OndertekeningWijzigingView {
  id: ColumnType<string, never, never>;
  domein: ColumnType<string, never, never>;
  geldt_van: ColumnType<string, never, never>;
  functie: ColumnType<string | null, never, never>;
  mandaatbesluit: ColumnType<string | null, never, never>;
  ingetrokken: ColumnType<boolean, never, never>;
  tijdstip: ColumnType<Date | null, never, never>;
  actor: ColumnType<string | null, never, never>;
  actortype: ColumnType<string | null, never, never>;
}

/** Hoeveel aangeboden besluiten op een antwoord wachten, per domein en ondertekening (migratie 0117). Alleen voor het beheer. */
export interface AangebodenOndertekeningView {
  domein: ColumnType<string, never, never>;
  functie: ColumnType<string | null, never, never>;
  mandaatbesluit: ColumnType<string | null, never, never>;
  aantal: ColumnType<number, never, never>;
}

/** Vanaf hoeveel dagen een termijn op `let op` staat, met een ingangsdag (R-077, migratie 0121). Alleen toevoegen. */
export interface SignaalgrensTabel {
  /** bigint identity; geen invoer. De volgorde van vastleggen. */
  id: ColumnType<string, never, never>;
  termijn: ColumnType<string, string, never>;
  /** Kalenderdatum JJJJ-MM-DD in Nederlandse tijd; zonder waarde vandaag. */
  geldt_van: ColumnType<string, string | undefined, never>;
  /** Leeg haalt weg wat er op die dag zou ingaan. */
  dagen: ColumnType<number | null, number | null, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** Een signaalgrens met wie haar vastlegde (migratie 0121). Alleen voor het beheer. */
export interface SignaalgrensWijzigingView {
  id: ColumnType<string, never, never>;
  termijn: ColumnType<string, never, never>;
  geldt_van: ColumnType<string, never, never>;
  dagen: ColumnType<number | null, never, never>;
  /** Altijd gevuld: elke rij is er na migratie 0121 bij gekomen, dus een beginstand is er niet. */
  tijdstip: ColumnType<Date, never, never>;
  actor: ColumnType<string, never, never>;
  actortype: ColumnType<string, never, never>;
}

/** Welke controle er aan staat, met een ingangsdag (R-078, migratie 0122). Alleen toevoegen; `teambeheer_<gemeente>` maakt haar alleen losser met een goedgekeurd voorstel (R-079). */
export interface ControleTabel {
  /** bigint identity; geen invoer. De volgorde van vastleggen. */
  id: ColumnType<string, never, never>;
  controle: ColumnType<string, string, never>;
  /** Kalenderdatum JJJJ-MM-DD in Nederlandse tijd; zonder waarde vandaag. */
  geldt_van: ColumnType<string, string | undefined, never>;
  /** Leeg haalt weg wat er op die dag zou ingaan. */
  aan: ColumnType<boolean | null, boolean | null, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
  /** Het goedgekeurde voorstel waarmee de controle losser werd (migratie 0123); leeg bij alle andere wijzigingen. */
  voorstel: ColumnType<string | null, string | undefined, never>;
}

/** Een vastlegging van een controle met wie haar deed (migratie 0122). Alleen voor het beheer. */
export interface ControleWijzigingView {
  id: ColumnType<string, never, never>;
  controle: ColumnType<string, never, never>;
  geldt_van: ColumnType<string, never, never>;
  aan: ColumnType<boolean | null, never, never>;
  /** Leeg bij wat er al stond toen het platform dit ging bijhouden. */
  tijdstip: ColumnType<Date | null, never, never>;
  actor: ColumnType<string | null, never, never>;
  actortype: ColumnType<string | null, never, never>;
  voorstel: ColumnType<string | null, never, never>;
}

/** Een voorstel van een beheerder om een controle losser te maken (R-079, migratie 0123). Alleen toevoegen; de actor komt uit de sessie. */
export interface VoorstelTabel {
  /** bigint identity; geen invoer. */
  id: ColumnType<string, never, never>;
  /** Null bij `beleid` (R-080, migratie 0124). */
  controle: ColumnType<string | null, string | undefined, never>;
  /** `uitzetten`, `intrekken` of `beleid`. */
  soort: ColumnType<string, string, never>;
  geldt_van: ColumnType<string, string, never>;
  waarom: ColumnType<string, string, never>;
  /** Alleen bij `beleid`, met de rest hieronder. Percentages in honderdste procenten, bedragen in centen. */
  geldt_tot_en_met: ColumnType<string | null, string | undefined, never>;
  bron: ColumnType<string | null, string | undefined, never>;
  vrijgesteld_percentage: ColumnType<number | null, number | undefined, never>;
  draagkrachtpercentage: ColumnType<number | null, number | undefined, never>;
  draagkrachtperiode: ColumnType<number | null, number | undefined, never>;
  drempelbedrag_toepassen: ColumnType<boolean | null, boolean | undefined, never>;
  /** Ook bij `beleid` null, als de gemeente er geen heeft. */
  eigen_drempelbedrag: ColumnType<number | null, number | null | undefined, never>;
  aanvraagtermijn: ColumnType<number | null, number | null | undefined, never>;
  /** De laatste vastlegging van de controle of het beleid die de beheerder zag; 0 zonder. */
  versie: ColumnType<string, string | number, never>;
  actor: ColumnType<string, never, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** Wanneer iemand beleid voor bijzondere bijstand vastlegde (R-080, migratie 0124); een view, zonder de waarden. */
export interface BeleidWijzigingView {
  id: ColumnType<string, never, never>;
  geldt_van: ColumnType<string, never, never>;
  geldt_tot_en_met: ColumnType<string, never, never>;
  bron: ColumnType<string, never, never>;
  voorstel: ColumnType<string | null, never, never>;
  tijdstip: ColumnType<Date, never, never>;
  actor: ColumnType<string, never, never>;
  actortype: ColumnType<string, never, never>;
}

/** Wat er met een voorstel gebeurde (R-079, migratie 0123), hoogstens één keer. Alleen toevoegen. */
export interface VoorstelAfhandelingTabel {
  voorstel: ColumnType<string, string, never>;
  /** `goedgekeurd`, `afgewezen` of `ingetrokken`. */
  uitkomst: ColumnType<string, string, never>;
  /** Alleen bij `afgewezen`. */
  reden: ColumnType<string | null, string | null | undefined, never>;
  actor: ColumnType<string, never, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** De lijst met voorzieningen van de gemeente (R-025, R-028; PL3). De beheerder voegt toe en verbetert een naam (R-075 van wmo-melding). */
export interface VoorzieningTabel {
  id: string;
  naam: string;
}

/** Een aanvraag (R-025): één per melding, onveranderlijk. Alleen toevoegen. */
export interface AanvraagTabel {
  id: string;
  melding: string;
  voorziening: string;
  /** Kalenderdatum JJJJ-MM-DD in Nederlandse tijd; bij registreren de dag van ontvangst. */
  aanvraagdatum: string;
  /** portaal | post | e-mail | balie */
  weg: string;
  /** Alleen bij de weg portaal: het tijdstip van bevestigen (B-007 art. 2:20). */
  ontvangen_op: ColumnType<Date | null, string | null | undefined, never>;
  /** Alleen bij registreren door de consulent: wanneer en door wie (intern ID). */
  geregistreerd_op: ColumnType<Date | null, string | null | undefined, never>;
  geregistreerd_door: string | null;
}

/**
 * Eén opgeslagen versie van de conceptbeschikking (R-028); de laatste telt. Alleen toevoegen. De motivering is vrije
 * tekst met persoonsgegevens: nooit loggen.
 */
export interface ConceptbeschikkingTabel {
  aanvraag: string;
  volgnummer: number;
  motivering: string | null;
  ingangsdatum: string | null;
  einddatum: string | null;
  omvang_volume: number | null;
  omvang_eenheid: string | null;
  omvang_frequentie: string | null;
  /** OP003 (R-031); met een reden. Standaard false. */
  niet_via_berichtenverkeer: ColumnType<boolean, boolean | undefined, never>;
  reden_niet_via_berichtenverkeer: string | null;
  /** toekenning | afwijzing (R-088; migratie 0129). De vijf kolommen hieronder zijn null bij een toekenning. */
  uitkomst: ColumnType<string, string | undefined, never>;
  afwijzingsgronden: ColumnType<string[] | null, string[] | null | undefined, never>;
  /** Alleen bij de grond `werkt niet mee`: wat de gemeente vroeg, en op welke dagen (JJJJ-MM-DD; lees ze als `text[]`). */
  gevraagd: ColumnType<string | null, string | null | undefined, never>;
  gevraagd_op: ColumnType<string[] | null, string[] | null | undefined, never>;
  steunt_op_afwijkende_gegevens: ColumnType<boolean | null, boolean | null | undefined, never>;
  /** Ging het toen om opvang of beschermd wonen? */
  opvang: ColumnType<boolean | null, boolean | null | undefined, never>;
  /** Intern ID van de consulent. */
  opgeslagen_door: string;
  opgeslagen_op: ColumnType<Date, string, never>;
}

/** De consulent bood één versie van het concept aan (R-028); hoogstens één keer per versie. Alleen toevoegen. */
export interface AanbiedingTabel {
  aanvraag: string;
  volgnummer: number;
  /** De versie van het verslag waarop is aangeboden; 0 zonder verslag, null van vóór migratie 0054. */
  verslagversie: number | null;
  /** De toets en de ondertekening die toen golden (migratie 0066, R-028); toets null is van vóór die migratie. */
  toets: string | null;
  functie: string | null;
  mandaatbesluit: string | null;
  /** De aanbieder en het product die toen golden (migratie 0118, R-028); alle drie null van vóór die migratie. */
  aanbieder: string | null;
  categorie: string | null;
  code: string | null;
  aangeboden_door: string;
  aangeboden_op: ColumnType<Date, string, never>;
}

/** De uitkomst van de toets op één aanbieding (R-029); hoogstens één. Alleen toevoegen. */
export interface ToetsTabel {
  aanvraag: string;
  volgnummer: number;
  /** goedgekeurd | teruggestuurd */
  uitkomst: string;
  /** Alleen bij teruggestuurd, en dan verplicht. */
  reden: string | null;
  getoetst_door: string;
  getoetst_op: ColumnType<Date, string, never>;
}

/** De vastgestelde en bekendgemaakte beschikking (R-030): één per aanvraag, verandert nooit. Alleen toevoegen. */
export interface BeschikkingTabel {
  aanvraag: string;
  /** De aangeboden versie van het concept die is vastgesteld. */
  volgnummer: number;
  /** De volledige tekst als momentopname, als JSON. */
  inhoud: ColumnType<unknown, string, never>;
  sjabloonversie: string;
  /** altijd | nooit: de instelling van de toets die gold bij het vaststellen (dreigingsmodel `besluit.md` BS-T6). */
  toets: string;
  /** 'portaal' of 'post' (migratie 0059). */
  kanaal: Generated<string>;
  /** Kalenderdatum JJJJ-MM-DD: de dag van vaststellen in Nederlandse tijd; via het portaal ook die van bekendmaken. */
  dagtekening: string;
  /** Null alleen via het portaal van vóór migratie 0059: dan is `bekendgemaakt_op` ook dit tijdstip. */
  vastgesteld_op: ColumnType<Date | null, string | null | undefined, never>;
  /** Null als de beschikking per post gaat: dan maakt `beschikking_verzending` haar bekend. */
  bekendgemaakt_op: ColumnType<Date | null, string | null, never>;
  /** Intern ID van de besluitvormer; staat niet op de beschikking (R-030). */
  vastgesteld_door: string;
  /** De commit van het image, of `onbekend`; null bij een besluit van vóór migratie 0084. */
  programmaversie: ColumnType<string | null, string | undefined, never>;
  /** De rol waarin de medewerker besloot; null bij een besluit van vóór migratie 0084. */
  rol: ColumnType<string | null, string | undefined, never>;
  /** toekenning | afwijzing | niet behandelen, gelijk aan de momentopname (R-088, R-090; migraties 0129 en 0133). */
  uitkomst: ColumnType<string, string | undefined, never>;
}

/** Dat de gemeente de cliënt om een reactie vroeg voordat zij afwijst (R-089; migratie 0130). Alleen toevoegen; de laatste telt. */
export interface ReactieverzoekTabel {
  aanvraag: string;
  volgnummer: number;
  /** Vrije tekst met persoonsgegevens. */
  afwijking: string;
  gevraagd_op: string;
  /** De laatste dag om te reageren. */
  uiterlijk: string;
  /** 'portaal' of 'post'. */
  kanaal: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de cliënt antwoordde (migratie 0130); hoogstens één per vraag. */
export interface ReactieOpVerzoekTabel {
  aanvraag: string;
  volgnummer: number;
  gereageerd_op: string;
  /** 'brief', 'e-mail', 'telefoon' of 'balie'. */
  weg: string;
  /** Vrije tekst met persoonsgegevens. */
  inhoud: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Dat de gemeente een melding of aanvraag doorstuurde (R-091; migratie 0135). Alleen toevoegen; hoogstens één per melding. */
export interface DoorsturingTabel {
  melding: string;
  /** 'andere gemeente' of 'andere instantie'. */
  soort: string;
  /** De naam van een organisatie. */
  naar: string;
  doorgestuurd_op: string;
  /** Vrije tekst van de consulent, ook voor de cliënt. */
  reden: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Elke keer dat een zaak zonder besluit dichtging of weer openging (R-092; migratie 0135). Alleen toevoegen; de laatste rij telt. */
export interface ZaaksluitingTabel {
  melding: string;
  /** Oneven is sluiten, even is heropenen. */
  volgnummer: number;
  /** 'gesloten' of 'heropend'. */
  handeling: string;
  reden: string | null;
  /** Bij 'cliënt wil niet verder': wanneer en hoe hij dat liet weten. */
  laten_weten_op: string | null;
  weg: string | null;
  /** Bij 'dubbel': het zaaknummer van de zaak die doorloopt. */
  andere_zaak: string | null;
  /** De zaak ging open doordat er alsnog een aanvraag kwam. */
  bij_aanvraag: Generated<boolean>;
  /** Intern ID van de consulent, of bij een aanvraag in het portaal van de cliënt. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** De zaken die nu gesloten zijn (migratie 0135): de ene plek die dat zegt. Een view. */
export interface GeslotenMeldingView {
  melding: ColumnType<string, never, never>;
  reden: ColumnType<string, never, never>;
  gesloten_op: ColumnType<Date, never, never>;
}

/** De berichten waarover geen mail meer uitgaat (R-092; migratie 0135). Een view, alleen voor de kennisgever. */
export interface BerichtZonderMailView {
  bericht: ColumnType<string, never, never>;
}

/** Dat de gemeente om een aanvulling vroeg (R-090; migratie 0133). Alleen toevoegen; hoogstens één per aanvraag. */
export interface AanvulverzoekTabel {
  aanvraag: string;
  /** Wat er ontbreekt, in de woorden van de consulent. */
  stukken: string[];
  gevraagd_op: string;
  /** De laatste dag om aan te vullen. */
  uiterlijk: string;
  /** 'portaal' of 'post'. */
  kanaal: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Dat een gevraagd stuk binnenkwam (migratie 0133); hoogstens één keer per stuk. */
export interface AanvulontvangstTabel {
  aanvraag: string;
  /** De plek in `stukken`, vanaf 1. */
  stuk: number;
  ontvangen_op: string;
  /** 'brief', 'e-mail', 'telefoon' of 'balie'. */
  weg: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Bij Jeugd telt de laatste vraag (R-094 van jeugd; migratie 0134): een vorige kan er alleen zijn als die brief nooit openging. */
export interface JeugdaanvulverzoekTabel extends AanvulverzoekTabel {
  /** Begint bij 1. */
  volgnummer: number;
}

export interface JeugdaanvulontvangstTabel extends AanvulontvangstTabel {
  volgnummer: number;
}

/** Uitstel van de beslistermijn waarmee de cliënt schriftelijk instemde (R-089; migratie 0130). Alleen toevoegen; elk uitstel telt. */
export interface BeslisuitstelTabel {
  aanvraag: string;
  volgnummer: number;
  ingestemd_op: string;
  /** 'brief' of 'e-mail'. */
  weg: string;
  /** De dagen waarop de termijn stilstaat, beide meegeteld. */
  eerste_dag: string;
  laatste_dag: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Dat de cliënt de aanvraag introk (migratie 0061); hoogstens één per aanvraag, alleen toevoegen. */
export interface AanvraagintrekkingTabel {
  aanvraag: string;
  /** De dag waarop de cliënt het liet weten. */
  ingetrokken_op: string;
  /** 'brief', 'e-mail', 'telefoon' of 'balie'. */
  weg: string;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wanneer de brief met een beschikking op de post ging (migratie 0059); hoogstens één per beschikking. */
export interface BeschikkingVerzendingTabel {
  aanvraag: string;
  /** De dag van bekendmaken. */
  verzonden_op: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** De nagebootste aanbieder van de gemeente (R-031, K8; migratie 0032). De beheerder voegt toe, en wijzigt de naam en de laatste dag (R-075). */
export interface AanbiederTabel {
  id: string;
  naam: string;
  /** Synthetische AGB-code, acht cijfers. */
  agb_code: string;
  /** De laatste dag waarop hulp van deze aanbieder nog kan ingaan (migratie 0083); JJJJ-MM-DD, null zonder einde. */
  laatste_dag: ColumnType<string | null, string | null | undefined, string | null>;
}

/**
 * Eén vastlegging van een product: bij de Wmo van een voorziening (`voorziening_product`, R-031), bij Jeugd van een aanbieder (`jeugdproduct`, R-044).
 * Een rij verandert nooit; wat er op een dag geldt, volgt uit de rijen (R-075 van wmo-melding; migratie 0119).
 */
export interface ProductTabel {
  /** Een getal van de database; pg levert bigint als string. */
  id: ColumnType<string, never, never>;
  voorziening: ColumnType<string, string, never>;
  aanbieder: ColumnType<string, string, never>;
  /** De productcategorie van de standaard, twee cijfers. */
  categorie: ColumnType<string, string, never>;
  /** De eigen productcode van de gemeente, hoogstens vijf posities. */
  code: ColumnType<string, string, never>;
  /** JJJJ-MM-DD, nooit vóór de dag van vastleggen; null geldt vanaf het begin. */
  geldt_van: ColumnType<string | null, string | null | undefined, never>;
  /** De laatste dag waarop hulp met dit product nog kan ingaan (migratie 0083); JJJJ-MM-DD, null zonder einde. */
  laatste_dag: ColumnType<string | null, string | null | undefined, never>;
  /** Haalt weg wat er op die dag zou ingaan. */
  ingetrokken: ColumnType<boolean, boolean | undefined, never>;
  vastgelegd_op: ColumnType<Date, never, never>;
}

/** Een wijziging van het aanbod uit de geschiedenis van de inrichting (migratie 0119). Alleen voor het beheer. */
export interface AanbodWijzigingView {
  id: ColumnType<string, never, never>;
  /** Null bij wat er al stond toen de geschiedenis begon. */
  tijdstip: ColumnType<Date | null, never, never>;
  actor: ColumnType<string | null, never, never>;
  actortype: ColumnType<string | null, never, never>;
  /** beginstand | toevoegen | wijzigen | verwijderen */
  soort: ColumnType<string, never, never>;
  /** aanbieder | voorziening | voorziening_product | jeugdproduct */
  tabel: ColumnType<string, never, never>;
  voorziening: ColumnType<string | null, never, never>;
  aanbieder: ColumnType<string | null, never, never>;
  naam: ColumnType<string | null, never, never>;
  agb_code: ColumnType<string | null, never, never>;
  categorie: ColumnType<string | null, never, never>;
  code: ColumnType<string | null, never, never>;
  geldt_van: ColumnType<string | null, never, never>;
  laatste_dag: ColumnType<string | null, never, never>;
  ingetrokken: ColumnType<boolean, never, never>;
  naam_oud: ColumnType<string | null, never, never>;
  laatste_dag_oud: ColumnType<string | null, never, never>;
}

/** Hoeveel aangeboden besluiten op een antwoord wachten, per product en ingangsdatum van de hulp (migratie 0119). Alleen voor het beheer. */
export interface AangebodenProductView {
  /** wmo | jeugd */
  domein: ColumnType<string, never, never>;
  voorziening: ColumnType<string, never, never>;
  /** Bij de Wmo null bij een aanbieding van vóór migratie 0118; categorie en code ook bij Jeugd. */
  aanbieder: ColumnType<string | null, never, never>;
  categorie: ColumnType<string | null, never, never>;
  code: ColumnType<string | null, never, never>;
  ingangsdatum: ColumnType<string | null, never, never>;
  aantal: ColumnType<number, never, never>;
}

/** Hoeveel aanvragen er per voorziening zijn, en hoeveel zonder besluit of intrekking (migratie 0119). Alleen voor het beheer. */
export interface AanvraagPerVoorzieningView {
  domein: ColumnType<string, never, never>;
  voorziening: ColumnType<string, never, never>;
  aantal: ColumnType<number, never, never>;
  zonder_besluit: ColumnType<number, never, never>;
}

/**
 * De toewijzing aan de aanbieder voor één beschikking (R-031; ADR-0038, optie 2A). Alleen toevoegen. Niet de
 * toewijzing van een melding aan een consulent (`toewijzing`).
 */
export interface ToewijzingAanbiederTabel {
  id: Generated<string>;
  /** De beschikking; haar sleutel is de aanvraag. */
  aanvraag: string;
  melding: string;
  /** Uit `toewijzingsnummer_reeks`; uniek binnen de gemeente, blijft gelijk bij opnieuw versturen (R-033). */
  toewijzingsnummer: number;
  aanbieder: string;
  categorie: string;
  code: string;
  /** [P] Het tijdstip van bekendmaken. */
  toegewezen_op: ColumnType<Date, string, never>;
  ingangsdatum: string;
  einddatum: string;
  omvang_volume: number;
  /** Een eenheid uit `EENHEDEN` (domein), met een check. */
  omvang_eenheid: string;
  /** Een frequentie uit `FREQUENTIES` (domein), met een check. */
  omvang_frequentie: string;
  /** OP003: dan is er geen uitgaand bericht. */
  niet_via_berichtenverkeer: Generated<boolean>;
  reden_niet_via_berichtenverkeer: string | null;
}

/**
 * Eén bericht in de uitgaande wachtrij (R-031, R-033). Alleen toevoegen; de stand wordt afgeleid uit de pogingen en
 * het retourbericht. De app-rol schrijft `inhoud` en leest haar niet; alleen de verzender leest de XML.
 */
export interface UitgaandBerichtTabel {
  id: Generated<string>;
  toewijzing: string;
  /** WMO301 */
  soort: string;
  /** Uit `berichtidentificatie_reeks`; uniek per soort (TR056). */
  identificatie: string;
  /** De dag waarop het bericht is gemaakt, in Nederlandse tijd. */
  dagtekening: string;
  /** bekendmaking | opnieuw versturen */
  aanleiding: string;
  /** De XML als momentopname; bevat persoonsgegevens: nooit loggen. */
  inhoud: string;
  gemaakt_op: ColumnType<Date, string, never>;
}

/** Een poging om een bericht aan te bieden (ADR-0038, optie 4A). Hoogstens één `aangenomen` per bericht. */
export interface VerzendpogingTabel {
  bericht: string;
  volgnummer: number;
  tijdstip: ColumnType<Date, string, never>;
  /** aangenomen | transportfout */
  uitkomst: string;
}

/** Het retourbericht bij één uitgaand bericht (R-032; IV028: precies één). */
export interface RetourberichtTabel {
  bericht: string;
  /** goedgekeurd | afgekeurd */
  uitkomst: string;
  retourcodes: ColumnType<string[], string[] | undefined, never>;
  identificatie_retour: string;
  dagtekening_retour: string;
  ontvangen_op: ColumnType<Date, string, never>;
}

/**
 * Wat de nagebootste keten doet met de berichten van één aanvraag (ADR-0038, optie 5A; migratie 0033). Zonder rij:
 * goedkeuren. Alleen de beheerrol schrijft; de verzender leest.
 */
export interface NagebootsteKetenAanwijzingTabel {
  aanvraag: string;
  /** goedkeuren | afkeuren | geen antwoord | transportfout */
  gedrag: string;
}

/**
 * Een categorie uit het selectiebesluit van de gemeente (R-034; ADR-0040, optie 1A; migratie 0037). Alleen de
 * beheerrol schrijft; de app-rol leest.
 */
export interface BewaarcategorieTabel {
  /** Het nummer uit het selectiebesluit, zoals 8.1.1 (B-052). */
  nummer: string;
  omschrijving: string;
  /** In jaren of in weken, nooit allebei (migratie 0110). */
  bewaartermijn_jaren: number | null;
  bewaartermijn_weken: Generated<number | null>;
  /** De bron waaruit de bewaartermijn volgt, zoals "Wmo 2015 art. 5.3.4". */
  grondslag: string;
  /** Het resultaat van de zaak waarbij de categorie hoort: `verstrekt`, en bij Inkomen ook `afgewezen` en `afgebroken`. Hoogstens één categorie per domein en resultaat. */
  resultaat: string;
  /** wmo, jeugd of inkomen (migraties 0053 en 0110). */
  domein: Generated<string>;
}

/**
 * Het oordeel van de teamleider over een zaak op de vernietigingslijst (R-035; ADR-0041, optie 1A; migratie 0038).
 * Alleen toevoegen; het laatste oordeel telt. Geen vreemde sleutel naar `melding`: het oordeel blijft als de zaak
 * weg is.
 */
export interface VernietigingsoordeelTabel {
  volgnummer: Generated<string>;
  /** Het ID van de melding. */
  zaak: string;
  /** akkoord | uitzondering */
  oordeel: string;
  /** Alleen bij een uitzondering; vrije tekst, hoogstens 500 tekens. */
  reden: string | null;
  /** Alleen bij een uitzondering: tot en met deze dag staat de zaak niet op de lijst. */
  einddatum: string | null;
  /** Intern ID van de teamleider, geen naam. */
  door: string;
  tijdstip: ColumnType<Date, string, never>;
  /** De laatste wijziging van de zaak toen het oordeel viel; een akkoord geldt zolang die dezelfde is. */
  laatste_wijziging: string;
}

/**
 * De verklaring van vernietiging, één per zaak (R-036; B-038 art. 4.2; migratie 0038). Alleen toevoegen; alleen
 * `objecten_verwijderd_op` wordt daarna één keer gezet (ADR-0041, optie 4A). Geen persoonsgegevens van de inwoner.
 */
export interface VernietigingsverklaringTabel {
  zaak: string;
  /** wmo, inkomen (migratie 0114) */
  domein: ColumnType<string, string, never>;
  /** Het nummer van de categorie, de omschrijving, de termijn en de grondslag zoals ze golden. */
  categorie: string;
  omschrijving: string;
  /** In jaren of in weken, nooit allebei (migratie 0114). */
  bewaartermijn_jaren: number | null;
  bewaartermijn_weken: ColumnType<number | null, number | null | undefined, never>;
  grondslag: string;
  laatste_wijziging: string;
  vroegste_dag: string;
  /** termijn verstreken */
  aanleiding: string;
  akkoord_door: string;
  akkoord_op: ColumnType<Date, string, never>;
  vernietigd_op: ColumnType<Date, string, never>;
  systeem: string;
  versie: string;
  wijze: string;
  aantal_documenten: number;
  objecten_verwijderd_op: ColumnType<Date | null, string | null | undefined, string | null>;
}

/** Een object van een vernietigde zaak dat nog uit de objectopslag weg moet (ADR-0041, optie 4A; migratie 0038). */
export interface TeVernietigenObjectTabel {
  zaak: string;
  objectsleutel: string;
}

/** Een aanvraag jeugdhulp (R-037 van jeugd; migratie 0045). De app-rol leest en voegt toe. */
export interface JeugdaanvraagTabel {
  id: string;
  /** Het nummer voor mensen, zoals 2026-000123 (R-051; migratie 0080). De database geeft het; het geeft nooit toegang. */
  zaaknummer: ColumnType<string, string | undefined, never>;
  team: string;
  /** portaal | verwijzing (R-111; migratie 0138) */
  weg: string;
  ontvangen_op: ColumnType<Date, string, never>;
  /** Kalenderdatum JJJJ-MM-DD in Nederlandse tijd; dag 0 van de beslistermijn (R-038). */
  datum_van_ontvangst: ColumnType<string, string, never>;
  voorziening: string;
  /** Synthetische vrije tekst; kan gezondheidsgegevens van een kind bevatten. Nooit loggen. Null bij een verwijzing. */
  hulpvraag: string | null;
  /** Wanneer de aanvrager bij het aanvragen instemde met berichten via het portaal (B-007 art. 2:8); null als niet. */
  instemming_portaal_op: ColumnType<Date | null, string | null, never>;
  /** De sleutel van de inzending uit het portaal (ADR-0046; migratie 0063); uniek, of null. */
  inzending: ColumnType<string | null, string | null | undefined, never>;
}

/** De ouder stemde na het aanvragen alsnog in met berichten via het portaal (migratie 0060); hoogstens één per aanvraag. */
export interface JeugdinstemmingTabel {
  aanvraag: string;
  ouder: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wie het kind en wie de aanvrager is, elk één per aanvraag (R-037 van jeugd). */
export interface JeugdbetrokkenheidTabel {
  aanvraag: string;
  /** jeugdige | aanvrager */
  rol: string;
  persoon: string;
  koppelgrond: string;
  koppelherkomst: string;
}

/** De vaststelling van één toets van het gezag (R-039 van jeugd). Bewijs, geen toegang. */
export interface JeugdbevoegdheidTabel {
  id: string;
  ouder: string;
  jeugdige: string;
  /** Null zolang er geen aanvraag bij hoort. */
  aanvraag: string | null;
  handeling: string;
  bron: string;
  antwoord: string;
  /** Zei de bron erbij dat het gezag in onderzoek is (migratie 0051)? Dan nooit `bevoegd`. */
  in_onderzoek: Generated<boolean>;
  uitkomst: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wie een aanvraag jeugdhulp kreeg (R-041 van jeugd; migratie 0046). Het hoogste nummer geldt nu. Alleen toevoegen. */
export interface JeugdtoewijzingTabel {
  aanvraag: string;
  nummer: number;
  /** Intern ID van de jeugdconsulent, geen naam; null als de aanvraag naar een ander team ging (migratie 0075). */
  consulent: string | null;
  /** Null als er niemand was van wie de zaak wegging; anders verplicht, uit een vaste lijst. */
  reden: string | null;
  toelichting: string | null;
  /** Intern ID van de jeugdteamleider. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
  /** Alleen zonder consulent (migratie 0075): van welk Jeugdteam en naar welk. */
  van_team: ColumnType<string | null, string | undefined, never>;
  naar_team: ColumnType<string | null, string | undefined, never>;
}

/** De consulent pakte precies deze toewijzing op (R-041 van jeugd; migratie 0046). Alleen toevoegen. */
export interface JeugdoppakkingTabel {
  aanvraag: string;
  nummer: number;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de consulent over de andere ouder vastlegde (R-040 van jeugd; migratie 0047). Het hoogste nummer geldt. Alleen toevoegen. */
export interface JeugdandereouderTabel {
  aanvraag: string;
  nummer: number;
  /** geen bezwaar gebleken | bezwaar | niet bereikt */
  uitkomst: string;
  /** Kalenderdatum JJJJ-MM-DD van het contact. */
  dag: ColumnType<string, string, never>;
  manier: string;
  /** Intern ID van de jeugdconsulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een blokkade voor een ouder en een kind, of het opheffen ervan (R-039 van jeugd; migratie 0047). Alleen toevoegen. */
export interface JeugdblokkadeTabel {
  ouder: string;
  jeugdige: string;
  nummer: number;
  /** geblokkeerd | opgeheven */
  soort: string;
  /** Uit een vaste lijst; null bij opheffen. */
  reden: string | null;
  /** De aanvraag waarbij de consulent dit vastlegde. */
  aanvraag: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een versie van de beoordeling (R-042 van jeugd; migratie 0048). Vrije tekst over een kind: nooit loggen. */
export interface JeugdbeoordelingTabel {
  aanvraag: string;
  versie: number;
  hulpvraag: string;
  problemen: string;
  nodige_hulp: string;
  eigen_mogelijkheden: string;
  andere_wet: string;
  betrokkenheid_kind: string;
  /** De functie, zonder cijfers. */
  verantwoordelijke: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een document bij een aanvraag jeugdhulp; de inhoud staat in de objectopslag (migratie 0048; ADR-0030). */
export interface JeugddocumentTabel {
  id: string;
  aanvraag: string;
  /** Uit een vaste lijst. */
  soort: string;
  mediatype: string;
  grootte: number;
  sha256: string;
  objectsleutel: string;
  objectversie: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Hoogstens één per document: vanaf dan ziet de ouder het, zolang R-039 slaagt. */
export interface JeugddocumentvrijgaveTabel {
  document: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** In welke gemeente het kind zijn woonplaats heeft (R-047 van jeugd; migratie 0049); de laatste rij telt. */
export interface JeugdwoonplaatsTabel {
  aanvraag: string;
  nummer: number;
  uitkomst: string;
  grond: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een versie van het conceptbesluit bij een aanvraag jeugdhulp (R-043 van jeugd; migratie 0049); leeg mag. */
export interface JeugdbesluitconceptTabel {
  aanvraag: string;
  versie: number;
  aanbieder: string | null;
  /** Vrije tekst over een kind; nooit loggen. */
  motivering: string | null;
  ingangsdatum: string | null;
  einddatum: string | null;
  omvang_volume: number | null;
  omvang_eenheid: string | null;
  omvang_frequentie: string | null;
  /** Niet null: de toewijzing gaat niet via het berichtenverkeer (R-044; migratie 0052). */
  reden_niet_via_berichtenverkeer: string | null;
  /** Het contactgegeven van de ouder als het geen adres is: tien cijfers. Nooit loggen. */
  telefoon_ouder: string | null;
  /** 'toekenning' of 'afwijzing' (R-093; migratie 0131). Bij een afwijzing zijn de kolommen van een toekenning leeg, en andersom. */
  uitkomst: ColumnType<string, string | undefined, never>;
  afwijzingsgronden: ColumnType<string[] | null, string[] | null | undefined, never>;
  /** Vrije tekst over een kind; nooit loggen. */
  gevraagd: ColumnType<string | null, string | null | undefined, never>;
  gevraagd_op: ColumnType<string[] | null, string[] | null | undefined, never>;
  steunt_op_afwijkende_gegevens: ColumnType<boolean | null, boolean | null | undefined, never>;
  /** Wie er als gezagsdrager in de JW301 gaat, als er geen aanvrager is (R-114; migratie 0138). */
  gezagsdrager: ColumnType<string | null, string | null | undefined, never>;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Aangeboden ter vaststelling: deze versie van het concept, met deze versie van de beoordeling. */
export interface JeugdaanbiedingTabel {
  aanvraag: string;
  concept: number;
  beoordeling: number;
  /** Onwaar alleen van vóór migratie 0066; dan zijn functie en mandaatbesluit null. */
  ondertekening_vastgelegd: ColumnType<boolean, true, never>;
  functie: string | null;
  mandaatbesluit: string | null;
  /** Het product van de aanbieder in het concept (migratie 0118, R-043); allebei null van vóór die migratie. */
  categorie: string | null;
  code: string | null;
  /** Waarop een afwijzing om eigen mogelijkheden toen steunde (R-093; migratie 0131); anders null. */
  artikel_verordening: ColumnType<string | null, string | null | undefined, never>;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** De jeugdbesluitvormer stuurde een aanbieding terug (R-043 van jeugd, migratie 0073); hoogstens één per aanbieding. */
export interface JeugdterugsturingTabel {
  aanvraag: string;
  concept: number;
  beoordeling: number;
  /** Vrije tekst over een kind: nooit loggen, nooit in de audit. */
  reden: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Hoogstens één per aanvraag. */
export interface JeugdbesluitTabel {
  aanvraag: string;
  concept: number;
  /** De momentopname, als JSON; nooit loggen. */
  inhoud: ColumnType<unknown, string, never>;
  /** De dag van vaststellen in Nederlandse tijd; via het portaal ook de dag van bekendmaken. */
  dagtekening: string;
  /** 'portaal' of 'post' (migratie 0058). */
  kanaal: Generated<string>;
  /** Null als het besluit per post gaat: dan maakt `jeugdbesluit_verzending` het bekend. */
  bekendgemaakt_op: ColumnType<Date | null, string | null, never>;
  vastgesteld_door: string;
  /** De commit van het image, of `onbekend`; null bij een besluit van vóór migratie 0084. */
  programmaversie: ColumnType<string | null, string | undefined, never>;
  /** De rol waarin de medewerker besloot; null bij een besluit van vóór migratie 0084. */
  rol: ColumnType<string | null, string | undefined, never>;
}

/** Wanneer de brief met een besluit op de post ging (migratie 0058); hoogstens één per besluit. */
export interface JeugdbesluitVerzendingTabel {
  aanvraag: string;
  /** De dag van bekendmaken. */
  verzonden_op: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Een bericht voor de ouder in het portaal (ADR-0031, aanvulling 2026-12-22). */
export interface JeugdberichtTabel {
  id: string;
  aanvraag: string;
  persoon: string;
  /** ontvangstbevestiging | besluit | aanvraag ingetrokken | reactie gevraagd */
  soort: string;
  /** De momentopname, als JSON; nooit loggen. */
  inhoud: ColumnType<unknown, string, never>;
  /** De datum die de mail noemt; null bij `aanvraag ingetrokken`. */
  datum: string | null;
  toegankelijk_op: ColumnType<Date, string, never>;
}

/** Een poging van de kennisgever bij een bericht van Jeugd (migratie 0050); alleen toevoegen. */
export interface JeugdkennisgevingTabel extends Omit<KennisgevingverzendingTabel, 'reden'> {
  /** Zoals bij `kennisgevingverzending`, en ook `niet meer bevoegd` en `gezagsbron`. */
  reden: string | null;
}

/** Wat de kennisgever leest van een bericht van Jeugd dat nog niet is afgehandeld (migratie 0050); een view. */
export interface JeugdberichtVoorKennisgevingView {
  id: ColumnType<string, never, never>;
  aanvraag: ColumnType<string, never, never>;
  /** De ouder voor wie het bericht is. */
  persoon: ColumnType<string, never, never>;
  soort: ColumnType<string, never, never>;
  datum: ColumnType<string | null, never, never>;
  toegankelijk_op: ColumnType<Date, never, never>;
  bsn_ouder: ColumnType<string, never, never>;
  jeugdige: ColumnType<string, never, never>;
  bsn_jeugdige: ColumnType<string, never, never>;
  geboortedatum: ColumnType<string, never, never>;
  geblokkeerd: ColumnType<boolean, never, never>;
}

/** De toewijzing van jeugdhulp aan de aanbieder (R-044 van jeugd; migratie 0052); hoogstens één per besluit. */
export interface JeugdaanbiedertoewijzingTabel {
  id: string;
  aanvraag: string;
  /** Uit `jeugdtoewijzingsnummer_reeks`: uniek binnen de gemeente en Jeugd. */
  toewijzingsnummer: number;
  aanbieder: string;
  categorie: string;
  code: string;
  toegewezen_op: ColumnType<Date, string, never>;
  ingangsdatum: string;
  einddatum: string;
  omvang_volume: number;
  omvang_eenheid: string;
  omvang_frequentie: string;
  reden_niet_via_berichtenverkeer: string | null;
  /** De referentie uit het verzoek van de aanbieder (R-114; migratie 0138). */
  referentie_aanbieder: ColumnType<string | null, string | null | undefined, never>;
  /** De ouder in de JW301 als er geen aanvrager is; null als er niemand in staat, of als het de aanvrager is. */
  gezagsdrager: ColumnType<string | null, string | null | undefined, never>;
}

/** De uitgaande berichten van Jeugd: een JW301 bij een toewijzing, of een JW316 bij een ontvangen bericht (migratie 0138). */
export interface JeugduitgaandberichtTabel extends Omit<UitgaandBerichtTabel, 'id' | 'soort' | 'toewijzing'> {
  id: string;
  toewijzing: ColumnType<string | null, string | undefined, never>;
  ontvangen: ColumnType<string | null, string | undefined, never>;
}

/** Een bericht van een aanbieder zoals het binnenkwam (R-110; migratie 0138). */
export interface JeugdontvangenberichtTabel {
  id: string;
  /** JW315 */
  soort: string;
  /** De AGB-code van de aanbieder. */
  afzender: string;
  identificatie: string;
  dagtekening: string;
  /** De XML; bevat persoonsgegevens van een kind: nooit loggen. De verzender leest haar niet terug. Null bij een afgekeurd bericht. */
  inhoud: string | null;
  uitkomst: string;
  retourcodes: string[];
  ontvangen_op: ColumnType<Date, string, never>;
}

/** Eén gevraagd product, met de zaak of waarom er geen is (R-110, R-111; migratie 0138). */
export interface JeugdverzoekTabel {
  id: string;
  bericht: string;
  volgnummer: number;
  aanvraag: string | null;
  reden_zonder_zaak: string | null;
  aanbieder: string;
  referentie: string;
  gezagsdrager_bekend: boolean | null;
  verwijzer_type: string;
  verwijzer_naam: string | null;
  verwijzer_code: string | null;
  categorie: string | null;
  code: string | null;
  ingangsdatum: string;
  einddatum: string | null;
  omvang_volume: number | null;
  omvang_eenheid: string | null;
  omvang_frequentie: string | null;
  budget: number | null;
  /** Vrije tekst van de aanbieder over een kind; nooit loggen. */
  commentaar: string | null;
  verwerkt_op: ColumnType<Date, string, never>;
}

/** De antwoorden over de verwijzing en het contract, bij een versie van de beoordeling (R-113; migratie 0138). */
export interface JeugdverwijzingstoetsTabel {
  aanvraag: string;
  versie: number;
  verwijzing: boolean | null;
  verwijzing_toelichting: string | null;
  contract: boolean | null;
  contract_toelichting: string | null;
  woonplaats_toelichting: string | null;
}

/** Wat de bron zei over wie het gezag heeft, zonder ouder die iets vroeg (ADR-0043, aanvulling 2027-01-02; migratie 0138). */
export interface JeugdgezagsvraagTabel {
  id: string;
  nummer: Generated<string>;
  aanvraag: string;
  handeling: string;
  bron: string;
  antwoord: string;
  in_onderzoek: boolean;
  uitkomst: string;
  tijdstip: ColumnType<Date, string, never>;
}

export interface JeugdgezagsdragerTabel {
  vraag: string;
  ouder: string;
}

/** Een ouder met gezag van wie de consulent de brief opende (R-114; migratie 0138). */
export interface JeugdbriefopeningTabel {
  vraag: string;
  ouder: string;
  aanvraag: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de nagebootste aanbieder stuurde en nog niet is opgehaald (ADR-0058; migratie 0138). */
export interface NagebootstVerzoekberichtTabel {
  id: Generated<string>;
  inhoud: string;
  verstuurd_op: ColumnType<Date, string | undefined, never>;
}

/** Waarom een toewijzing van Jeugd een mens nodig heeft (R-044, R-045 van jeugd); of de taak openstaat, wordt afgeleid. */
export interface JeugdtoewijzingstaakTabel {
  id: Generated<string>;
  toewijzing: string;
  /** Het bericht waar het om gaat, of null als er geen bericht kon of mocht komen. */
  bericht: string | null;
  reden: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de ketenverzender leest van een bericht van Jeugd dat nog niet is aangenomen (migratie 0052); een view. */
export interface JeugdberichtTeVerzendenView {
  id: ColumnType<string, never, never>;
  toewijzing: ColumnType<string | null, never, never>;
  gemaakt_op: ColumnType<Date, never, never>;
  aanvraag: ColumnType<string | null, never, never>;
  toegewezen_op: ColumnType<Date | null, never, never>;
  /** Null als er geen ouder in het bericht staat: een retourbericht, of een toewijzing zonder gezagsdrager (migratie 0138). */
  ouder: ColumnType<string | null, never, never>;
  bsn_ouder: ColumnType<string | null, never, never>;
  jeugdige: ColumnType<string | null, never, never>;
  bsn_jeugdige: ColumnType<string | null, never, never>;
  geboortedatum: ColumnType<string | null, never, never>;
  geblokkeerd: ColumnType<boolean, never, never>;
  /** Wanneer het gezag voor een verzending het laatst is getoetst. */
  getoetst_op: ColumnType<Date | null, never, never>;
  getoetste_uitkomst: ColumnType<string | null, never, never>;
}

/** De JW301 van een bericht van Jeugd dat nog niet is aangenomen, voor de ketenverzender (migratie 0055); een view. */
export interface JeugdberichtinhoudTeVerzendenView {
  id: ColumnType<string, never, never>;
  inhoud: ColumnType<string, never, never>;
}

/** De consulent sloot een taak af (ADR-0029). */
export interface JeugdtaakafsluitingTabel {
  aanvraag: string;
  taak: string;
  /** Bij de taak `toewijzing`: welke rij uit `jeugdtoewijzingstaak` dicht is (migratie 0052). */
  toewijzingstaak: string | null;
  /** Bij de taak `retourbericht na sluiten`: hoeveel antwoorden van de aanbieder er toen waren (migratie 0053). */
  retouren_gezien: ColumnType<number | null, number | null | undefined, never>;
  /** Bij de taak `toewijzing`: hoe het met de hulp verder ging, met een toelichting (migratie 0071); null van vóór die migratie. */
  uitkomst: ColumnType<string | null, string | null | undefined, never>;
  toelichting: ColumnType<string | null, string | null | undefined, never>;
  /** Het bericht dat de consulent hiermee introk (migratie 0071). */
  ingetrokken_bericht: ColumnType<string | null, string | null | undefined, never>;
  tijdstip: ColumnType<Date, string, never>;
  actor: string;
}

/** Een gesloten dossier van Jeugd (migratie 0053); alleen toevoegen. */
export interface JeugdsluitingTabel {
  aanvraag: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
  /** Hoeveel antwoorden van de aanbieder er bij het sluiten waren; wat er later bij komt, is een taak. */
  retouren_gezien: number;
}

/** Dat de gemeente een aanvraag jeugdhulp doorstuurde (R-095; migratie 0136). Alleen toevoegen; hoogstens één per aanvraag. */
export interface JeugddoorsturingTabel {
  aanvraag: string;
  /** 'andere gemeente' of 'andere instantie'. */
  soort: string;
  /** De naam van een organisatie. */
  naar: string;
  doorgestuurd_op: string;
  /** Vrije tekst van de consulent, ook voor de ouder. */
  reden: string;
  /** 'portaal' of 'post'; leeg als er niets uitgaat, omdat de ouder niet meer bevoegd is. */
  kanaal: string | null;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Elke keer dat een Jeugdzaak zonder besluit dichtging of weer openging (R-096; migratie 0136). Alleen toevoegen; de laatste rij telt. */
export interface JeugdzaaksluitingTabel {
  aanvraag: string;
  /** Oneven is sluiten, even is heropenen. */
  volgnummer: number;
  /** 'gesloten' of 'heropend'. */
  handeling: string;
  /** 'dubbel' of 'overleden'. */
  reden: string | null;
  /** Bij 'dubbel': het zaaknummer van de zaak die doorloopt, en of dezelfde ouder die zaak aanvroeg (R-040). */
  andere_zaak: string | null;
  zelfde_ouder: boolean | null;
  /** 'portaal' of 'post'; leeg als er niets uitgaat. */
  kanaal: string | null;
  /** Intern ID van de consulent. */
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** De dossiers van Jeugd die nu dicht zijn (migratie 0136): de ene plek die dat zegt. Een view. */
export interface GeslotenJeugddossierView {
  aanvraag: ColumnType<string, never, never>;
  /** De reden van sluiten zonder besluit (R-096); leeg bij het gewone sluiten (R-046), intrekken en doorsturen. */
  reden: ColumnType<string | null, never, never>;
  gesloten_op: ColumnType<Date, never, never>;
  retouren_gezien: ColumnType<number, never, never>;
}

/** De ouder trok de aanvraag in (R-049 van jeugd; migratie 0062); alleen toevoegen. */
export interface JeugdintrekkingTabel {
  aanvraag: string;
  /** De dag waarop de ouder het liet weten. */
  ingetrokken_op: string;
  weg: string;
  actor: string;
  tijdstip: ColumnType<Date, string, never>;
}

/** Wat de nagebootste gezagsbron over een testkind zegt (ADR-0043). Alleen de beheerrol schrijft. */
export interface NagebootsteGezagsbronAanwijzingTabel {
  /** Het nummer van de persoonslijst in de testset, geen BSN. */
  kind: string;
  antwoord: string;
  gezagsdragers: string[];
  in_onderzoek: Generated<boolean>;
}
