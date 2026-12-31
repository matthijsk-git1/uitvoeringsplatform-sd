import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-034 De bewaartermijn van een zaak (docs/context/archief/regels.md).
// - B-001, Wmo 2015 art. 5.3.4 lid 1: vijftien jaar vanaf de laatste wijziging.
// - B-052, selectielijst 2020, procestype 8, resultaat 8.1.1; par. 1.5: alles bij een zaak krijgt dezelfde
//   waardering, op het resultaat van de zaak.
// - B-038, Archiefregeling 2026 art. 2.5: per document de categorie en de bewaartermijn.
// - Per zaak rekenen, wat een vastlegging is en "geen categorie": eigen productregel [P] (ST3, ST4 in
//   docs/ontwerp/plan-stap-10.md). ADR-0040: de categorie uit een tabel per gemeente (1A), de laatste wijziging uit
//   de audit (2A), de categorie uit het resultaat (3A). Niets hiervan wordt opgeslagen (ADR-0029).

/** Het resultaat van een afgehandelde zaak. Er is er één: welke categorie bij afwijzen en intrekken hoort, is nog een vraag (R-034, [Q]). */
export type Resultaat = 'verstrekt';

/** Een categorie uit het selectiebesluit van de gemeente (B-052), zoals 8.1.1. */
export interface Bewaarcategorie {
  readonly nummer: string;
  readonly omschrijving: string;
  readonly bewaartermijnJaren: number;
  /** De bron waaruit de bewaartermijn volgt, zoals "Wmo 2015 art. 5.3.4". */
  readonly grondslag: string;
  /** Het resultaat van de zaak waarbij de categorie hoort. */
  readonly resultaat: Resultaat;
}

/** Wat het domein van de zaak moet weten om het resultaat af te leiden. */
export interface AfhandelingVanZaak {
  /** De status van de melding (R-004). */
  readonly status: string;
  /**
   * De dag waarop de toekenning is bekendgemaakt (R-030), of null als er geen is. Een afwijzing (R-088) telt hier niet: die heeft nog geen
   * categorie.
   */
  readonly bekendgemaaktOp: Kalenderdatum | null;
}

/** Eén auditregel bij de zaak, zoals de adapter hem vindt. */
export interface Vastleggingsspoor {
  /** ISO-tijdstip met tijdzone. */
  readonly tijdstip: string;
  readonly handeling: string;
  /** medewerker | persoon | systeem | inlog | beheer (ADR-0025). */
  readonly actortype: string;
  readonly objecttype: string;
  /** Het doel uit R-005. */
  readonly doel: string;
}

export const GEEN_CATEGORIE = 'geen categorie';

/** De bewaring van een zaak op een peildatum: afgeleid, nooit opgeslagen. */
export interface BewaringVanZaak {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly bewaartermijnJaren: number;
  readonly laatsteWijziging: Kalenderdatum;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
}

/** Wat een onderdeel van de zaak (een document, een versie van het verslag, een bericht) van de zaak overneemt. */
export interface BewaringVanOnderdeel {
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
}

/**
 * R-034, ADR-0040 optie 3A: een melding die `afgerond` is door het bekendmaken van een toekenning heeft het
 * resultaat "verstrekt". Elke andere zaak heeft nog geen resultaat. Op een peildatum van vóór het bekendmaken had de
 * zaak dat resultaat nog niet (ADR-0015): dan is er geen categorie, ook als de zaak nu is afgerond.
 */
export function resultaatVan(zaak: AfhandelingVanZaak, peildatum: Kalenderdatum): Resultaat | null {
  if (zaak.status !== 'afgerond' || zaak.bekendgemaaktOp === null) return null;
  return zaak.bekendgemaaktOp <= peildatum ? 'verstrekt' : null;
}

/**
 * De categorie die de gemeente voor dit resultaat heeft, of null (ST4: het systeem verzint geen termijn). Twee
 * categorieën voor één resultaat is een fout in de inrichting: het systeem kiest dan niet.
 */
export function categorieBij(
  resultaat: Resultaat | null,
  categorieen: readonly Bewaarcategorie[],
): Bewaarcategorie | null {
  if (resultaat === null) return null;
  const passend = categorieen.filter((c) => c.resultaat === resultaat);
  if (passend.length > 1) {
    throw new Error(
      `Meer dan één bewaarcategorie voor het resultaat ${resultaat}: ${passend.map((c) => c.nummer).join(', ')}`,
    );
  }
  return passend[0] ?? null;
}

/**
 * R-034: een vastlegging voegt iets bij de zaak toe of verandert iets. Een raadpleging, een geweigerde poging, een
 * verzoek dat op een lock strandde, een back-up en een herstel zijn dat niet (ADR-0040, optie 2A). De weigeringen
 * heten per use case anders en eindigen op ` geweigerd` of ` bezet`, zoals bij "wie zag mijn gegevens" (R-024).
 * Ook de controle van de vernietigingslijst is er geen: een akkoord of een uitzondering (doel `bewaartermijn
 * bewaken`, R-035) zegt iets over het bewaren van de zaak en verandert de zaak niet. Anders zou het akkoord zichzelf
 * laten vervallen en de vroegste dag vijftien jaar opschuiven.
 */
export function isVastlegging(spoor: Vastleggingsspoor): boolean {
  if (spoor.handeling === 'raadplegen') return false;
  if (spoor.handeling.endsWith(' geweigerd') || spoor.handeling.endsWith(' bezet')) return false;
  if (spoor.doel === 'bewaartermijn bewaken') return false;
  // De beheerscripts (back-up, herstel) schrijven als `beheer` op de database, niet op een zaak.
  if (spoor.actortype === 'beheer' || spoor.objecttype === 'database') return false;
  return true;
}

/**
 * R-034, B-001 art. 5.3.4 lid 1: de kalenderdag in Nederlandse tijd van de laatste vastlegging op of voor de
 * peildatum (ADR-0015), of null als er geen is.
 */
export function laatsteWijziging(sporen: readonly Vastleggingsspoor[], peildatum: Kalenderdatum): Kalenderdatum | null {
  let laatste: Kalenderdatum | null = null;
  for (const spoor of sporen) {
    if (!isVastlegging(spoor)) continue;
    const dag = kalenderdatum(dagInNederland(spoor.tijdstip));
    if (dag > peildatum) continue;
    if (laatste === null || dag > laatste) laatste = dag;
  }
  return laatste;
}

/**
 * R-034: dezelfde dag en maand, zoveel jaar na de laatste wijziging als de bewaartermijn telt. Is dat 29 februari
 * in een jaar zonder die dag, dan 1 maart [A]. De Algemene termijnenwet verschuift de dag niet: het is geen termijn
 * voor de inwoner [A].
 */
export function vroegsteDagVanVernietigen(laatste: Kalenderdatum, bewaartermijnJaren: number): Kalenderdatum {
  if (!Number.isInteger(bewaartermijnJaren) || bewaartermijnJaren < 1) {
    throw new Error(`Ongeldige bewaartermijn in jaren: ${String(bewaartermijnJaren)}`);
  }
  const [jaar, maand, dag] = laatste.split('-').map(Number) as [number, number, number];
  // 29 februari in een jaar zonder die dag rolt in UTC door naar 1 maart.
  return kalenderdatum(new Date(Date.UTC(jaar + bewaartermijnJaren, maand - 1, dag)).toISOString().slice(0, 10));
}

/**
 * R-034: de bewaring van een zaak op een peildatum, of "geen categorie" (ST4). Een zaak met een categorie heeft
 * altijd een vastlegging: afronden is er zelf een. Ontbreekt ze, dan klopt de afleiding uit de audit niet, en dat
 * is een fout: een te vroege dag mag niet stil ontstaan (ADR-0040, optie 2A).
 */
export function bewaringVanZaak(
  zaak: AfhandelingVanZaak,
  sporen: readonly Vastleggingsspoor[],
  categorieen: readonly Bewaarcategorie[],
  peildatum: Kalenderdatum,
): BewaringVanZaak | typeof GEEN_CATEGORIE {
  const categorie = categorieBij(resultaatVan(zaak, peildatum), categorieen);
  return categorie === null ? GEEN_CATEGORIE : bewaringBij(categorie, laatsteWijziging(sporen, peildatum));
}

/** De bewaring bij een categorie en de laatste vastlegging; voor elk domein dezelfde rekenregel. */
export function bewaringBij(categorie: Bewaarcategorie, laatste: Kalenderdatum | null): BewaringVanZaak {
  if (laatste === null) {
    throw new Error('Een zaak met een categorie heeft geen vastlegging in de audit op of voor de peildatum');
  }
  return {
    categorie: { nummer: categorie.nummer, omschrijving: categorie.omschrijving },
    grondslag: categorie.grondslag,
    bewaartermijnJaren: categorie.bewaartermijnJaren,
    laatsteWijziging: laatste,
    vroegsteDagVanVernietigen: vroegsteDagVanVernietigen(laatste, categorie.bewaartermijnJaren),
  };
}

/** R-034, B-052 par. 1.5: een onderdeel heeft geen eigen termijn; het neemt die van de zaak over. */
export function bewaringVanOnderdeel(
  zaak: BewaringVanZaak | typeof GEEN_CATEGORIE,
): BewaringVanOnderdeel | typeof GEEN_CATEGORIE {
  if (zaak === GEEN_CATEGORIE) return GEEN_CATEGORIE;
  return {
    categorie: zaak.categorie,
    grondslag: zaak.grondslag,
    vroegsteDagVanVernietigen: zaak.vroegsteDagVanVernietigen,
  };
}
