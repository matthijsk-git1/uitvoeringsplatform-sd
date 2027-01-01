import { OngeldigeInvoer } from '../../wmo-melding/application/melding-herverdelen.js';
import type { VerstrektVerslag } from '../../wmo-melding/application/meldingpoort.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { binnenDeTabel, uitlegBuitenDeTabel } from '../../kalender/domain/feestdagen.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bepaalBeslistermijn, binnenBeslistermijn } from '../domain/beslistermijn.js';
import { type Aanbod, isGestopt, isOpHuidigAanbod } from '../../berichtenverkeer/domain/aanbod.js';
import { type Bekendmakingskanaal, bepaalBezwaartermijn, type OntbrekendDeel } from '../domain/beschikking.js';
import { artikelBij, isOpvangOfBeschermdWonen, mogelijkeGronden } from '../domain/afwijzing.js';
import { AFWIJZINGSGRONDEN, type Afwijzingsgrond } from '../../afwijzen/domain/gronden.js';
import { isReactieOpen, type Reactie, type Reactieverzoek } from '../../afwijzen/domain/reactieverzoek.js';
import {
  type Gevraagdstuk,
  isAangevuldNa,
  type NietBehandelen,
  nietBehandelenOp,
  standVanDeAanvulling,
  type StandVanDeAanvulling,
  stilstandVan,
} from '../../afwijzen/domain/aanvulling.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';
import {
  type Besluitinrichting,
  type Conceptinhoud,
  isOpHuidigeInrichting,
  isOpLaatsteVerslag,
  ontbrekendeDelen,
  redenVervallen,
  type Stand,
  standVan,
  type VasteBlokken,
  vasteBlokken,
  type VerplichtDeel,
  type Vervalreden,
} from '../domain/conceptbeschikking.js';
import type { ProductVanGemeente } from '../domain/toewijzing.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type {
  Aanbieding,
  Beschikkingopslag,
  Conceptversie,
  Instelling,
  Toets,
  VastgelegdeAanvulling,
  VastgelegdReactieverzoek,
  VastgelegdUitstel,
  VastgelegdeIntrekking,
  Vaststelling,
} from './beschikkingopslag.js';

// Wat voorbereiden, toetsen en (in stap B7) vaststellen delen: het dossier van één aanvraag, gelezen binnen de
// transactie, met de afgeleide stand (R-029; ADR-0037, optie 2A), en de weigeringen.

/** De handeling kan niet (422), met een vaste reden naast de zin; nooit gegevens van de melding of de persoon. */
export class BeschikkingGeweigerd extends OngeldigeInvoer {
  constructor(
    readonly reden: string,
    /** Bij `onvolledig`: welke verplichte delen ontbreken (R-028; bij vaststellen ook de ondertekening, R-030). */
    readonly ontbreekt?: readonly OntbrekendDeel[],
  ) {
    super(reden);
    this.name = 'BeschikkingGeweigerd';
  }
}

/**
 * De conceptbeschikking of het verslag is intussen veranderd, of de beschikking staat niet meer in de stand die de
 * handeling vraagt: 409.
 */
export class StandVeranderd extends Error {
  constructor(
    readonly reden:
      | 'concept veranderd'
      /** Een nieuwe versie van het verslag: de aanbieding is vervallen, of de handeling ging uit van een andere versie. */
      | 'verslag veranderd'
      /** De toets of de ondertekening van de gemeente is sinds het aanbieden veranderd (ADR-0037, aanvulling 2026-12-24). */
      | 'inrichting veranderd'
      /** Het laatste gevraagde stuk kwam binnen, of de vier weken zijn voorbij (R-090). */
      | 'niet behandelen kan niet meer'
      /** Er kwam een gevraagd stuk binnen nadat het besluit was aangeboden (R-090). */
      | 'aanvulling ontvangen'
      /** De aanbieder of het product van de voorziening is sinds het aanbieden veranderd (ADR-0052, aanvulling 2026-12-28). */
      | 'aanbod veranderd'
      /** De gemeente kent het product op de ingangsdatum niet meer toe (ADR-0051, aanvulling 2026-12-25). */
      | 'product beëindigd'
      | 'product nog niet ingegaan'
      | 'al aangeboden'
      | 'niet in deze stand'
      | 'al vastgesteld'
      | 'nog niet vastgesteld'
      | 'al bekendgemaakt'
      /** Alsnog instemmen met berichten via het portaal: de cliënt deed dat al (R-025). */
      | 'al ingestemd'
      /** De cliënt trok de aanvraag in; er verandert niets meer (R-048). */
      | 'ingetrokken'
      /** Doorsturen kan niet meer: het besluit ligt bij een ander (R-091). */
      | 'besluit aangeboden'
      /** De gemeente stuurde de zaak door (R-091); er verandert niets meer. */
      | 'doorgestuurd'
      /** De zaak is gesloten (R-092); eerst heropenen. */
      | 'zaak gesloten'
      | 'zaak niet gesloten'
      /** Er loopt al een vraag om een reactie (R-089). */
      | 'reactie al gevraagd'
      /** Er is geen vraag, of de reactie is al vastgelegd (R-089). */
      | 'geen reactie verwacht'
      /** De reactie hoort bij een eerdere vraag dan de laatste (R-089). */
      | 'er is een nieuwere vraag'
      /** Om aanvulling vragen kan één keer (R-090). */
      | 'aanvulling al gevraagd'
      | 'geen aanvulling gevraagd'
      | 'stuk is er al',
  ) {
    super(reden);
    this.name = 'StandVeranderd';
  }
}

/** Zonder de rol in het token: 403, met een auditregel (ADR-0037, optie 3A). */
export class GeenRol extends Error {
  constructor() {
    super('Geen toegang met deze rol');
    this.name = 'GeenRol';
  }
}

/**
 * Wat er op het scherm stond van wie aanbiedt, toetst of vaststelt: de versie van het concept, en de versie van het
 * verslag (null als er geen verslag stond). De handeling gaat alleen door als beide nog de laatste zijn.
 */
export interface GezieneVersies {
  readonly versie?: number | undefined;
  readonly verslagversie?: number | null | undefined;
}

export interface Dossier {
  readonly aanvraag: OpgeslagenAanvraag;
  /** Het nummer waaronder de zaak bekend is (R-051). */
  readonly zaaknummer: string;
  readonly instelling: Instelling;
  readonly versies: readonly Conceptversie[];
  /** De laatste versie van het concept; undefined als er nog niets is opgeslagen. */
  readonly laatste: Conceptversie | undefined;
  /** De aanbieding en de toets van die laatste versie. */
  readonly aanbieding: Aanbieding | undefined;
  readonly toets: Toets | undefined;
  /** De laatst verstrekte versie van het verslag, in dezelfde transactie gelezen als de rest; undefined zonder. */
  readonly verslag: VerstrektVerslag | undefined;
  /** Undefined zolang er niet is vastgesteld. */
  readonly vaststelling: Vaststelling | undefined;
  /** Undefined zolang de aanvraag niet is ingetrokken (R-048). */
  readonly intrekking: VastgelegdeIntrekking | undefined;
  /** De vragen om een reactie, de oudste eerst (R-089). */
  readonly reactieverzoeken: readonly VastgelegdReactieverzoek[];
  /** Uitstel waarmee de cliënt instemde (R-089). */
  readonly uitstel: readonly VastgelegdUitstel[];
  /** De vraag om aanvulling met wat er binnenkwam (R-090); undefined als die er niet is. */
  readonly aanvulling: VastgelegdeAanvulling | undefined;
  /** Of de gemeente vandaag kan besluiten de aanvraag niet te behandelen (R-090); null als dat niet kan. */
  readonly nietBehandelen: NietBehandelen | null;
  /** De dag waarop dit dossier is gelezen. */
  readonly vandaag: Kalenderdatum;
  /** Gaat de aanvraag over opvang of beschermd wonen, volgens het product van nu (R-088)? */
  readonly opvang: boolean;
  /** Null zolang er geen concept is en de aanvraag niet is ingetrokken, doorgestuurd of gesloten. */
  readonly stand: Stand | null;
  /** Alleen in de stand `aanbieding vervallen`: waarom (`redenVervallen`). */
  readonly vervallenDoor: Vervalreden | null;
  /** De laatste dag waarop de gevraagde voorziening nog kan ingaan, of null (R-028). */
  readonly laatsteDag: Kalenderdatum | null;
  /** Niet null: het product gaat pas op deze dag in, en de hulp eerder (R-028). */
  readonly eersteDag: Kalenderdatum | null;
  /**
   * Wie de hulp levert, met welk product: na het vaststellen zoals het bij de aanbieding vastligt, daarvoor zoals de gemeente het nu heeft. Undefined
   * als de gemeente er geen heeft ingesteld, en bij een vastgestelde afwijzing.
   */
  readonly aanbod: ProductVanGemeente | undefined;
  /** Wie een versie opsloeg of aanbood (R-029). */
  readonly voorbereiders: readonly string[];
  /** De laatste toets, als die terugstuurde: de consulent ziet de reden (GC-148). */
  readonly teruggestuurd: Toets | undefined;
}

/** Undefined als de gemeente niet is ingesteld. */
export async function leesDossier(
  opslag: Beschikkingopslag,
  aanvraag: OpgeslagenAanvraag,
  vandaag: Kalenderdatum,
): Promise<Dossier | undefined> {
  const instelling = await opslag.instelling();
  if (instelling === undefined) return undefined;
  const zaaknummer = (await opslag.zaaknummers([aanvraag.melding])).get(aanvraag.melding);
  if (zaaknummer === undefined) throw new Error('Een aanvraag zonder melding');
  const versies = await opslag.conceptversies(aanvraag.id);
  const aanbiedingen = await opslag.aanbiedingen(aanvraag.id);
  const toetsen = await opslag.toetsen(aanvraag.id);
  const vaststelling = await opslag.vaststelling(aanvraag.id);
  const intrekking = await opslag.intrekking(aanvraag.id);
  const einde = (await opslag.eindeVan(aanvraag.melding))?.soort ?? null;
  const reactieverzoeken = await opslag.reactieverzoeken(aanvraag.id);
  const uitstel = await opslag.uitstel(aanvraag.id);
  const aanvulling = await opslag.aanvulling(aanvraag.id);
  const nietBehandelen = nietBehandelenOp(aanvulling, vandaag);
  const verslag = await opslag.laatsteVerstrekteVersie(aanvraag.melding);
  const laatste = versies.at(-1);
  const aanbieding = laatste && aanbiedingen.find((a) => a.volgnummer === laatste.volgnummer);
  const toets = laatste && toetsen.find((t) => t.volgnummer === laatste.volgnummer);
  const laatsteToets = [...toetsen].sort((a, b) => a.volgnummer - b.volgnummer).at(-1);
  const product = await opslag.productBij(aanvraag.voorziening.id, laatste?.ingangsdatum ?? null);
  // Wat pas later ingaat, geldt niet voor deze hulp.
  const huidigAanbod = product === undefined || product.eersteDag !== null ? null : product;
  const laatsteDag = product?.laatsteDag ?? null;
  // Een ander product of een andere aanbieder verandert niets aan een afwijzing (R-088) of aan niet behandelen (R-090).
  const zonderHulp = laatste !== undefined && laatste.uitkomst !== 'toekenning';
  const geldigheid = {
    opLaatsteVerslag: aanbieding !== undefined && isOpLaatsteVerslag(aanbieding.verslagversie, verslag?.versie),
    opHuidigeInrichting: aanbieding !== undefined && isOpHuidigeInrichting(aanbieding.inrichting, instelling),
    opHuidigAanbod: zonderHulp || (aanbieding !== undefined && isOpHuidigAanbod(aanbieding.aanbod, huidigAanbod)),
    productBeeindigd: !zonderHulp && isGestopt(laatsteDag, laatste?.ingangsdatum ?? null),
    nietBehandelenVoorbij: laatste?.uitkomst === 'niet behandelen' && nietBehandelen === null,
    aangevuld: aanbieding !== undefined && isAangevuldNa(aanvulling?.ontvangen ?? [], aanbieding.op),
  };
  const stand =
    laatste === undefined
      ? intrekking === undefined
        ? einde
        : 'ingetrokken'
      : standVan({
          toets: instelling.toets,
          ingetrokken: intrekking !== undefined,
          einde,
          vastgesteld: vaststelling !== undefined,
          bekendgemaakt: vaststelling?.bekendgemaaktOp != null,
          aangeboden: aanbieding !== undefined,
          uitkomst: toets?.uitkomst ?? null,
          ...geldigheid,
        });
  return {
    aanvraag,
    zaaknummer,
    instelling,
    versies,
    laatste,
    aanbieding,
    toets,
    verslag,
    vaststelling,
    intrekking,
    reactieverzoeken,
    uitstel,
    aanvulling,
    nietBehandelen,
    vandaag,
    opvang: isOpvangOfBeschermdWonen(product?.categorie ?? null),
    stand,
    vervallenDoor: stand === 'aanbieding vervallen' ? redenVervallen(geldigheid) : null,
    laatsteDag,
    eersteDag: product?.eersteDag ?? null,
    aanbod:
      vaststelling === undefined
        ? product
        : zonderHulp
          ? undefined
          : aanbieding?.aanbod
            ? await vastgelegdAanbod(opslag, aanbieding.aanbod)
            : product,
    voorbereiders: [...new Set([...versies.map((v) => v.opgeslagenDoor), ...aanbiedingen.map((a) => a.door)])],
    teruggestuurd: laatsteToets?.uitkomst === 'teruggestuurd' ? laatsteToets : undefined,
  };
}

/** De AGB-code hoort bij de aanbieder en ligt niet vast bij de aanbieding. */
async function vastgelegdAanbod(opslag: Beschikkingopslag, aanbod: Aanbod): Promise<ProductVanGemeente> {
  const agbCode = await opslag.agbCodeVan(aanbod.aanbieder);
  if (agbCode === undefined) throw new Error('Een aanbieding met een aanbieder die er niet is');
  return { ...aanbod, agbCode };
}

/** Wie de hulp levert zoals consulent, toetser en besluitvormer het zien, vóór ze iets doen (R-028). */
export interface AanbodInBeschikking extends Aanbod {
  /** De naam van de aanbieder, een organisatie. */
  readonly naam: string;
}

export const AANBOD_VELDEN = [
  'aanbieder',
  'naam',
  'categorie',
  'code',
] as const satisfies readonly (keyof AanbodInBeschikking)[];

export async function aanbodOmTeTonen(
  opslag: Beschikkingopslag,
  dossier: Dossier,
): Promise<AanbodInBeschikking | null> {
  // Na het bekendmaken telt wat er is toegewezen, ook bij een aanbieding waarbij nog niets vastlag.
  const toegewezen =
    dossier.stand === 'bekendgemaakt' ? await opslag.toewijzingBij(dossier.aanvraag.melding) : undefined;
  const aanbod: Aanbod | undefined = toegewezen ?? dossier.aanbod;
  if (aanbod === undefined) return null;
  const { aanbieder, categorie, code } = aanbod;
  return { aanbieder, naam: (await opslag.naamVanAanbieder(aanbieder)) ?? '', categorie, code };
}

/** Wat de consulent van een vastgestelde beschikking ziet, naast haar tekst (R-030). */
export interface VastgesteldInBeschikking {
  /** De dag van vaststellen. */
  readonly dagtekening: Kalenderdatum;
  /** De dag van bekendmaken; null als de brief nog op de post moet. */
  readonly bekendgemaaktOp: Kalenderdatum | null;
  /** De laatste dag voor bezwaar; null zonder bekendmaking, of als ze niet te bepalen is (ADR-0015). */
  readonly bezwaarTot: Kalenderdatum | null;
}

export function vastgesteldOmTeTonen({ dagtekening, bekendgemaaktOp }: Vaststelling): VastgesteldInBeschikking {
  const bezwaarTot =
    bekendgemaaktOp === null
      ? null
      : binnenDeTabel(
          () => bepaalBezwaartermijn(bekendgemaaktOp).laatsteDag,
          () => null,
        );
  return { dagtekening, bekendgemaaktOp, bezwaarTot };
}

/**
 * [F] B-007 art. 2:8: zonder instemming van de cliënt niet via het portaal. Wat is vastgesteld, verandert niet meer. Na een
 * intrekking gaat het om de bevestiging: die staat in het portaal, of gaat per post (R-048).
 */
export async function kanaalVan(opslag: Beschikkingopslag, dossier: Dossier): Promise<Bekendmakingskanaal> {
  if (dossier.vaststelling !== undefined) return dossier.vaststelling.kanaal;
  if (dossier.intrekking !== undefined) {
    return (await opslag.heeftIntrekkingsbericht(dossier.aanvraag.melding)) ? 'portaal' : 'post';
  }
  const cliënt = await opslag.cliëntVan(dossier.aanvraag.melding);
  return cliënt !== undefined && (await opslag.heeftInstemming(cliënt)) ? 'portaal' : 'post';
}

/** Waarom er aan de beschikking niets verandert: ze is vastgesteld, of de zaak eindigde zonder besluit. Anders undefined. */
export function nietMeerTeWijzigen(dossier: Dossier): StandVeranderd | undefined {
  if (dossier.stand === 'ingetrokken') return new StandVeranderd('ingetrokken');
  if (dossier.stand === 'doorgestuurd') return new StandVeranderd('doorgestuurd');
  if (dossier.stand === 'gesloten') return new StandVeranderd('zaak gesloten');
  if (dossier.stand === 'bekendgemaakt') return new StandVeranderd('al bekendgemaakt');
  if (dossier.stand === 'vastgesteld, nog te versturen') return new StandVeranderd('al vastgesteld');
  return undefined;
}

/** [A] De naam van de gemeente op de beschikking: de naam uit de configuratie met een hoofdletter. */
export const naamVanGemeente = (gemeente: GemeenteId): string => gemeente.charAt(0).toUpperCase() + gemeente.slice(1);

export const inhoudVan = (versie: Conceptversie): Conceptinhoud => ({
  uitkomst: versie.uitkomst,
  afwijzing: versie.afwijzing === null ? null : { ...versie.afwijzing },
  motivering: versie.motivering,
  ingangsdatum: versie.ingangsdatum,
  einddatum: versie.einddatum,
  omvang: { ...versie.omvang },
  redenNietViaBerichtenverkeer: versie.redenNietViaBerichtenverkeer,
});

/** Wat een aanbieding van de instelling vastlegt, om later mee te vergelijken. */
export const besluitinrichtingVan = ({ toets, functie, mandaatbesluit }: Instelling): Besluitinrichting => ({
  toets,
  functie,
  mandaatbesluit,
});

/** De aanvraag zoals voorbereider, toetser en besluitvormer haar zien: zonder wie registreerde. */
export interface AanvraagInBeschikking {
  readonly id: string;
  readonly melding: string;
  readonly aanvraagdatum: string;
  readonly weg: string;
  readonly voorziening: { readonly id: string; readonly naam: string };
  readonly beslistermijn: BeslistermijnOmTeTonen;
}

/** De beslistermijn (R-026) om te tonen; zonder einddatum als de feestdagentabel het jaar niet dekt (ADR-0015). */
export interface BeslistermijnOmTeTonen {
  readonly einddatum: Kalenderdatum | null;
  readonly uitleg: string;
  /** Wacht de gemeente op een aanvulling (R-090)? Dan is er nog geen einddatum. */
  readonly staatStil: boolean;
}

export const beslistermijnOmTeTonen = (
  {
    aanvraagdatum,
    uitstel,
    aanvulling,
  }: {
    readonly aanvraagdatum: Kalenderdatum;
    readonly uitstel: readonly Uitstelperiode[];
    readonly aanvulling: VastgelegdeAanvulling | undefined;
  },
  vandaag: Kalenderdatum,
): BeslistermijnOmTeTonen =>
  binnenDeTabel(
    () => {
      const stilstand = aanvulling === undefined ? null : stilstandVan(aanvulling, vandaag);
      const { einddatum, uitleg } = bepaalBeslistermijn(aanvraagdatum, uitstel, stilstand);
      return { einddatum, uitleg, staatStil: einddatum === null };
    },
    (fout) => ({ einddatum: null, uitleg: uitlegBuitenDeTabel(fout), staatStil: false }),
  );

/** De beslistermijn van een dossier, op de dag waarop het is gelezen. */
export const termijnVan = ({ aanvraag, uitstel, aanvulling, vandaag }: Dossier): BeslistermijnOmTeTonen =>
  beslistermijnOmTeTonen({ aanvraagdatum: aanvraag.aanvraagdatum, uitstel, aanvulling }, vandaag);

/** GC-154: is er op de dag van bekendmaken binnen de termijn beslist? Null als het einde niet te bepalen is. Een termijn die stilstaat, is niet voorbij. */
export const opTijd = (
  bekendgemaaktOp: Kalenderdatum,
  { einddatum, staatStil }: Pick<BeslistermijnOmTeTonen, 'einddatum' | 'staatStil'>,
): boolean | null => {
  if (staatStil) return true;
  return einddatum === null ? null : binnenBeslistermijn(bekendgemaaktOp, einddatum).binnenTermijn;
};

export function aanvraagInBeschikking(dossier: Dossier): AanvraagInBeschikking {
  const { aanvraag } = dossier;
  return {
    id: aanvraag.id,
    melding: aanvraag.melding,
    aanvraagdatum: aanvraag.aanvraagdatum,
    weg: aanvraag.weg,
    voorziening: { id: aanvraag.voorziening.id, naam: aanvraag.voorziening.naam },
    beslistermijn: termijnVan(dossier),
  };
}

/** Het concept zoals het getoond wordt: de versie en wat de consulent invulde, zonder wie het opsloeg. */
export interface ConceptInBeschikking extends Conceptinhoud {
  readonly versie: number;
  readonly opgeslagenOp: string;
  readonly ontbreekt: readonly VerplichtDeel[];
}

export function conceptInBeschikking(versie: Conceptversie): ConceptInBeschikking {
  const inhoud = inhoudVan(versie);
  return {
    versie: versie.volgnummer,
    ...inhoud,
    opgeslagenOp: versie.opgeslagenOp,
    ontbreekt: ontbrekendeDelen(inhoud),
  };
}

/** Een grond waarop de consulent kan afwijzen (R-088), met het artikel, en of ze bij deze voorziening kan. */
export interface TeKiezenGrond {
  readonly grond: Afwijzingsgrond;
  readonly artikel: string;
  readonly kan: boolean;
}

export const teKiezenGronden = ({ opvang }: Dossier): TeKiezenGrond[] =>
  AFWIJZINGSGRONDEN.map((grond) => ({
    grond,
    artikel: artikelBij(grond, opvang),
    kan: mogelijkeGronden(opvang).includes(grond),
  }));

/** Een vraag om een reactie (R-089) zoals consulent, toetser en besluitvormer haar zien: zonder wie haar stelde. */
export interface ReactieverzoekInBeschikking extends Reactieverzoek {
  readonly kanaal: Bekendmakingskanaal;
  /** Kan de cliënt nog reageren, en deed hij dat nog niet? */
  readonly open: boolean;
  readonly reactie: Reactie | null;
}

export const REACTIEVERZOEK_VELDEN = {
  verzoek: ['afwijking', 'gevraagdOp', 'uiterlijk', 'kanaal', 'open', 'reactie'],
  reactie: ['gereageerdOp', 'weg', 'inhoud'],
} as const satisfies {
  readonly verzoek: readonly (keyof ReactieverzoekInBeschikking)[];
  readonly reactie: readonly (keyof Reactie)[];
};

export const reactieverzoekenOmTeTonen = (dossier: Dossier, vandaag: Kalenderdatum): ReactieverzoekInBeschikking[] =>
  dossier.reactieverzoeken.map((v) => ({
    afwijking: v.afwijking,
    gevraagdOp: v.gevraagdOp,
    uiterlijk: v.uiterlijk,
    kanaal: v.kanaal,
    open: isReactieOpen(v, vandaag),
    reactie:
      v.reactie === null
        ? null
        : { gereageerdOp: v.reactie.gereageerdOp, weg: v.reactie.weg, inhoud: v.reactie.inhoud },
  }));

/** De vraag om aanvulling (R-090) zoals consulent, toetser en besluitvormer haar zien: zonder wie haar stelde. */
export interface AanvullingInBeschikking extends StandVanDeAanvulling {
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  readonly kanaal: Bekendmakingskanaal;
  /** Tot en met welke dag een besluit om de aanvraag niet te behandelen bekend kan worden; null als dat vandaag niet kan. */
  readonly nietBehandelenTotEnMet: Kalenderdatum | null;
}

export const AANVULLING_VELDEN = {
  aanvulling: ['stand', 'stukken', 'gevraagdOp', 'uiterlijk', 'kanaal', 'nietBehandelenTotEnMet'],
  stuk: ['stuk', 'omschrijving', 'ontvangenOp', 'weg'],
} as const satisfies {
  readonly aanvulling: readonly (keyof AanvullingInBeschikking)[];
  readonly stuk: readonly (keyof Gevraagdstuk)[];
};

export function aanvullingOmTeTonen({
  aanvulling,
  nietBehandelen,
  vandaag,
}: Pick<Dossier, 'aanvulling' | 'nietBehandelen' | 'vandaag'>): AanvullingInBeschikking | null {
  if (aanvulling === undefined) return null;
  const { gevraagdOp, uiterlijk, kanaal } = aanvulling.verzoek;
  return {
    ...standVanDeAanvulling(aanvulling, vandaag),
    gevraagdOp,
    uiterlijk,
    kanaal,
    nietBehandelenTotEnMet: nietBehandelen?.bekendTotEnMet ?? null,
  };
}

export function blokkenVoor(gemeente: GemeenteId, dossier: Dossier): VasteBlokken {
  const { verslag } = dossier;
  return vasteBlokken({
    aanvraagdatum: dossier.aanvraag.aanvraagdatum,
    voorziening: dossier.aanvraag.voorziening,
    gemeente: naamVanGemeente(gemeente),
    functie: dossier.instelling.functie,
    mandaatbesluit: dossier.instelling.mandaatbesluit,
    verslag: verslag === undefined ? null : { versie: verslag.versie, verstrektOp: verslag.verstrektOp },
    besluit: dossier.laatste ?? null,
  });
}

/**
 * De vaste delen zoals de consulent ze ziet. Wat is vastgesteld, verandert niet meer (R-030): dan komen ze uit de
 * beschikking zelf, en niet uit de inrichting en het verslag van nu.
 */
export async function blokkenOmTeTonen(
  opslag: Beschikkingopslag,
  gemeente: GemeenteId,
  dossier: Dossier,
): Promise<VasteBlokken> {
  if (dossier.vaststelling === undefined) return blokkenVoor(gemeente, dossier);
  const tekst = await opslag.vastgesteldeTekst(dossier.aanvraag.id);
  if (tekst === undefined) throw new Error('Een vaststelling zonder beschikking');
  return {
    sjabloonversie: tekst.sjabloonversie,
    aanvraagdatum: tekst.aanvraagdatum,
    voorziening: { id: tekst.voorziening.id, naam: tekst.voorziening.naam },
    uitkomst: tekst.uitkomst,
    wettelijkVoorschrift: tekst.wettelijkVoorschrift,
    rechtsmiddelen: tekst.rechtsmiddelen,
    namens: tekst.namens,
    mandaatbesluit: tekst.mandaatbesluit,
    verslag: tekst.verslag === null ? null : { ...tekst.verslag },
  };
}
