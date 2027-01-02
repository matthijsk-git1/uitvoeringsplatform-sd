import type { Eenheid, Frequentie } from '../../berichtenverkeer/domain/toewijzingsbericht.js';
import { leeftijdOp } from '../../kalender/domain/leeftijd.js';
import { geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { LEEFTIJDSGRENS } from './bevoegdheid.js';

// R-110 tot en met R-112 Een verzoek om toewijzing van een aanbieder (docs/context/jeugd/regels.md; ADR-0058).
// - B-024, Jeugdwet art. 2.6 lid 1 onder e [F]: jeugdhulp is ook toegankelijk na verwijzing door huisarts, medisch specialist en jeugdarts.
// - B-062 [F]: wat er in een JW315 staat. Hoe dat XML is, weet alleen de adapter.
// - B-061 [F]: TR056 (identificatie uniek per verzender), TR383 (referentie uniek binnen het bericht), TR386 (hetzelfde product alleen in
//   perioden die elkaar niet overlappen), met de retourcodes die daarbij horen.
// - B-061 OP274 [F]: binnen vijf werkdagen een antwoord per product.
// De peildatum komt binnen als parameter; het domein leest de klok niet.

/** [F] B-062, `LDT_TypeVerwijzer`, in de woorden van het domein. */
export const VERWIJZERTYPES = [
  'gemeente',
  'huisarts',
  'jeugdarts',
  'gecertificeerde instelling',
  'medisch specialist',
  'geen verwijzer',
  'rechter of justitie',
] as const;
export type Verwijzertype = (typeof VERWIJZERTYPES)[number];

/** [P] De verwijzers die deze ronde in het platform gaan; een ander type handelt de gemeente erbuiten af (R-111, R-116). */
const VERWIJZENDE_ARTSEN: readonly Verwijzertype[] = ['huisarts', 'jeugdarts', 'medisch specialist'];

/** Waarom er uit een gevraagd product geen zaak kwam (R-110). */
export const REDENEN_ZONDER_ZAAK = ['kind onbekend', 'geen jeugdteam'] as const;
export type RedenZonderZaak = (typeof REDENEN_ZONDER_ZAAK)[number];

export interface Verwijzer {
  readonly type: Verwijzertype;
  readonly naam: string | null;
  /** De AGB-code van de verwijzer. */
  readonly code: string | null;
}

/** Eén product waar een aanbieder om vraagt. Alles wat in het bericht mag ontbreken, is null. */
export interface GevraagdProduct {
  /** Waarmee de aanbieder het antwoord herkent. */
  readonly referentie: string;
  readonly categorie: string | null;
  readonly code: string | null;
  readonly ingangsdatum: Kalenderdatum;
  readonly einddatum: Kalenderdatum | null;
  readonly omvang: { readonly volume: number; readonly eenheid: Eenheid; readonly frequentie: Frequentie } | null;
  /** In euro's. */
  readonly budget: number | null;
  readonly verwijzer: Verwijzer;
  /** Vrije tekst over een kind: nooit loggen, nooit in de audit. */
  readonly commentaar: string | null;
}

/** Waaraan een bericht te herkennen is, en aan wie het antwoord moet. */
export interface Berichtkenmerk {
  /** De AGB-code van de aanbieder. */
  readonly afzender: string;
  readonly ontvanger: string;
  readonly identificatie: string;
  readonly dagtekening: string;
}

/** Een JW315, in de woorden van het domein. */
export interface Verzoekbericht extends Berichtkenmerk {
  readonly kind: { readonly bsn: string; readonly geboortedatum: string };
  /** Kent de aanbieder de gezagsdrager al? Null als hij er niets over zei (B-061 OP002x1). */
  readonly gezagsdragerBekend: boolean | null;
  readonly producten: readonly GevraagdProduct[];
}

/**
 * [F] B-061, kolom retourcode van de technische regels. `0001` staat bij de regels die over het bericht zelf gaan. [A] Het systeem gebruikt die ook voor een bericht
 * dat niet door de XSD komt, voor een andere ontvanger en voor een onbekende afzender; [Q] servicedesk iStandaarden.
 */
export const RETOURCODE = { techniek: '0001', 'identificatie gebruikt': '9056' } as const;

const overlapt = (a: GevraagdProduct, b: GevraagdProduct): boolean =>
  (b.einddatum === null || a.ingangsdatum <= b.einddatum) && (a.einddatum === null || b.ingangsdatum <= a.einddatum);

/** Klopt wat er in het bericht zelf staat met TR383 en TR386? */
export const isSamenhangend = ({ producten }: Verzoekbericht): boolean =>
  producten.every((een, i) =>
    producten
      .slice(i + 1)
      .every(
        (ander) =>
          een.referentie !== ander.referentie &&
          (een.categorie === null ||
            een.categorie !== ander.categorie ||
            een.code !== ander.code ||
            !overlapt(een, ander)),
      ),
  );

/** Wat het systeem over een ontvangen bericht weet, naast het bericht zelf. */
export interface Ontvangstfeiten {
  readonly gemeentecode: string | null;
  readonly kentAfzender: boolean;
  /** Stuurde deze aanbieder al een ander bericht met dezelfde identificatie? */
  readonly identificatieGebruikt: boolean;
}

/** De retourcodes bij een ontvangen bericht; leeg als het goed is (R-110). `verzoek` is null als het niet in het formaat past. */
export function retourcodesBij(
  kenmerk: Berichtkenmerk,
  verzoek: Verzoekbericht | null,
  feiten: Ontvangstfeiten,
): string[] {
  if (kenmerk.ontvanger !== feiten.gemeentecode || !feiten.kentAfzender) return [RETOURCODE.techniek];
  if (verzoek === null || !isSamenhangend(verzoek)) return [RETOURCODE.techniek];
  return feiten.identificatieGebruikt ? [RETOURCODE['identificatie gebruikt']] : [];
}

/** Waarom een verzoek deze ronde niet in het platform wordt beoordeeld (R-111, R-116). */
export type RedenBuitenDezeRonde = 'andere verwijzer' | 'kind twaalf of ouder';

/** Null: de zaak kan hier verder. De leeftijd telt op de datum van ontvangst; wordt het kind later twaalf, dan loopt de zaak door. */
export function buitenDezeRonde(
  verwijzer: Verwijzertype,
  geboortedatum: Kalenderdatum,
  datumVanOntvangst: Kalenderdatum,
): RedenBuitenDezeRonde | null {
  if (!VERWIJZENDE_ARTSEN.includes(verwijzer)) return 'andere verwijzer';
  return leeftijdOp(geboortedatum, datumVanOntvangst) >= LEEFTIJDSGRENS ? 'kind twaalf of ouder' : null;
}

const WERKDAGEN = 5;

/** De uiterste antwoorddag (R-112): de vijfde werkdag na ontvangst. Die dag valt dus nooit in een weekend en schuift niet op. */
export function uitersteAntwoorddag(datumVanOntvangst: Kalenderdatum): Kalenderdatum {
  let dag = datumVanOntvangst;
  for (let geteld = 0; geteld < WERKDAGEN;) {
    dag = plusDagen(dag, 1);
    if (geenWerkdagVolgensAtw(dag) === null) geteld += 1;
  }
  return dag;
}
