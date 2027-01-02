import { type Toewijzingsreden, verdwijntVanzelf } from './aanbiedertoewijzing.js';
import type { AndereOuderUitkomst } from './andere-ouder.js';
import { type Bevoegdheidsuitkomst, type Bronantwoord, LEEFTIJDSGRENS } from './bevoegdheid.js';

// R-039, R-040, R-043, R-044 en R-046 De taken van de jeugdconsulent (docs/context/jeugd/regels.md). Een taak volgt uit wat er is
// vastgelegd en staat nergens opgeslagen (ADR-0029): hoogstens één per soort, ze horen vanzelf bij wie de zaak nu heeft
// (V-J11), en ze verdwijnen zodra er is gedaan wat nodig was. Sommige taken vragen een oordeel dat het systeem niet kan
// zien; die sluit de consulent zelf af, en alleen dat afsluiten is een rij. Eigen productregel [P]. Dat de verzender zelf merkt dat een
// retourbericht ontbreekt, staat in B-061 OP090.

/** Wat de consulent zelf afsluit. */
export const AF_TE_SLUITEN_TAKEN = [
  'bevoegdheid veranderd',
  'bekendmaking aan de andere ouder',
  'toewijzing',
  'retourbericht na sluiten',
] as const;
export type AfTeSluitenTaak = (typeof AF_TE_SLUITEN_TAKEN)[number];

/** Een taak over de toewijzing noemt meteen waarom, zodat de consulent niet hoeft te zoeken (R-044). */
export type Jeugdtaak =
  | 'andere ouder'
  | 'kind twaalf geworden'
  | 'besluit teruggestuurd'
  | 'besluit opnieuw aanbieden'
  | 'besluit versturen'
  | 'gezag vaststellen'
  | 'blokkade bij een ouder'
  | 'buiten het platform afhandelen'
  | Exclude<AfTeSluitenTaak, 'toewijzing'>
  | `toewijzing: ${Toewijzingsreden}`;

/** Welke soort de consulent met deze taak afsluit; undefined als ze niet met de hand dichtgaat. */
export const afTeSluiten = (taak: string): AfTeSluitenTaak | undefined =>
  AF_TE_SLUITEN_TAKEN.find((t) =>
    t === 'toewijzing' ? taak.startsWith(TOEWIJZING) && !gaatVanzelfDicht(taak) : t === taak,
  );

const TOEWIJZING = 'toewijzing: ';
/** Een taak over een toewijzing die nog wacht: het systeem probeert het zelf, en de taak verdwijnt als het lukt (R-044). */
export const gaatVanzelfDicht = (taak: string): boolean =>
  taak.startsWith(TOEWIJZING) && verdwijntVanzelf(taak.slice(TOEWIJZING.length));

/** De handelingen van de gemeente waarbij het gezag opnieuw wordt getoetst (R-039). */
export const GETOETSTE_GEMEENTEHANDELINGEN = [
  'vaststellen',
  'mailen',
  'brief openen',
  'intrekken',
  'intrekkingsbrief openen',
  'reactie vragen',
  'reactiebrief openen',
  'aanvulling vragen',
  'aanvulbrief openen',
  'doorsturen',
  'zaak sluiten',
  'eindebrief openen',
] as const;
export type GetoetsteGemeentehandeling = (typeof GETOETSTE_GEMEENTEHANDELINGEN)[number];

/** De uitkomst van één toets bij een handeling van de gemeente. */
export interface ToetsBijHandeling {
  readonly handeling: GetoetsteGemeentehandeling;
  readonly antwoord: Bronantwoord;
  readonly uitkomst: Bevoegdheidsuitkomst;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

interface Afsluiting {
  readonly taak: AfTeSluitenTaak;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

/** Wat na het afsluiten opnieuw gebeurt, is een nieuwe taak. */
const isOpen = (
  afgesloten: readonly Afsluiting[],
  taak: Exclude<AfTeSluitenTaak, 'toewijzing'>,
  sinds: string,
): boolean => !afgesloten.some((a) => a.taak === taak && Date.parse(a.tijdstip) >= Date.parse(sinds));

/** De taken van een open dossier; na het sluiten geldt `takenNaSluiten`. */
export function openTaken(zaak: {
  /** Heeft volgens het laatste antwoord van de bron ook een andere ouder het gezag? */
  readonly andereOuderNodig: boolean;
  readonly laatsteUitkomst: AndereOuderUitkomst | undefined;
  /** Null als de geboortedatum niet bekend is. */
  readonly leeftijd: number | null;
  /** In volgorde van tijd. */
  readonly toetsen: readonly ToetsBijHandeling[];
  /** Stuurde de jeugdbesluitvormer de laatste aanbieding terug (R-043)? Opslaan is nog geen antwoord: de taak blijft tot er opnieuw is aangeboden. */
  readonly teruggestuurd: boolean;
  /**
   * Geldt de laatste aanbieding niet meer, omdat de gemeente daarna iets aan haar inrichting wijzigde (R-043), of omdat er nog een gevraagd stuk
   * binnenkwam of niet behandelen niet meer kan (R-094)?
   */
  readonly opnieuwAanbieden: boolean;
  /** Is het besluit vastgesteld, en moet het nog per post worden verstuurd (R-043)? */
  readonly teVersturen: boolean;
  readonly bekendgemaakt: boolean;
  /** Waarom de toewijzing nu iemand nodig heeft, of null (R-044, R-045). */
  readonly toewijzing: Toewijzingsreden | null;
  /** Wat de consulent afsloot. */
  readonly afgesloten: readonly Afsluiting[];
}): Jeugdtaak[] {
  const taken: Jeugdtaak[] = [];
  const { andereOuderNodig, laatsteUitkomst, leeftijd, toetsen } = zaak;
  if (andereOuderNodig && (laatsteUitkomst === 'bezwaar' || laatsteUitkomst === 'niet bereikt')) {
    taken.push('andere ouder');
  }
  if (leeftijd !== null && leeftijd >= LEEFTIJDSGRENS) taken.push('kind twaalf geworden');
  const laatste = toetsen.at(-1);
  if (laatste?.uitkomst === 'niet bevoegd' && isOpen(zaak.afgesloten, 'bevoegdheid veranderd', laatste.tijdstip)) {
    taken.push('bevoegdheid veranderd');
  }
  if (zaak.teruggestuurd) taken.push('besluit teruggestuurd');
  if (zaak.opnieuwAanbieden) taken.push('besluit opnieuw aanbieden');
  if (zaak.teVersturen) taken.push('besluit versturen');
  const besluit = toetsen.filter((t) => t.handeling === 'vaststellen').at(-1);
  if (
    zaak.bekendgemaakt &&
    besluit?.antwoord === 'gezamenlijk ouderlijk gezag' &&
    isOpen(zaak.afgesloten, 'bekendmaking aan de andere ouder', besluit.tijdstip)
  ) {
    taken.push('bekendmaking aan de andere ouder');
  }
  if (zaak.toewijzing !== null) taken.push(`toewijzing: ${zaak.toewijzing}`);
  return taken;
}

/**
 * De taken van een open dossier dat met een verwijzing begon (R-111, R-113, R-114). Er is geen aanvrager, dus geen andere ouder en geen bevoegdheid die
 * verandert. Dat het kind twaalf wordt, verandert niets: alles gaat toch al per brief.
 */
export function openTakenNaVerwijzing(
  zaak: Pick<
    Parameters<typeof openTaken>[0],
    'teruggestuurd' | 'opnieuwAanbieden' | 'teVersturen' | 'bekendgemaakt' | 'toewijzing'
  > & {
    /** Kan deze zaak hier niet verder: een andere verwijzer, of een kind van twaalf of ouder? */
    readonly buitenDezeRonde: boolean;
    /** Zei de bron het laatst dat het gezag niet vaststaat? */
    readonly gezagOnzeker: boolean;
    /** Geldt er een blokkade voor een ouder met gezag (R-039)? */
    readonly geblokkeerd: boolean;
  },
): Jeugdtaak[] {
  const taken: Jeugdtaak[] = [];
  if (!zaak.bekendgemaakt) {
    if (zaak.buitenDezeRonde) taken.push('buiten het platform afhandelen');
    if (zaak.gezagOnzeker) taken.push('gezag vaststellen');
    if (zaak.geblokkeerd) taken.push('blokkade bij een ouder');
  }
  if (zaak.teruggestuurd) taken.push('besluit teruggestuurd');
  if (zaak.opnieuwAanbieden) taken.push('besluit opnieuw aanbieden');
  if (zaak.teVersturen) taken.push('besluit versturen');
  if (zaak.toewijzing !== null) taken.push(`toewijzing: ${zaak.toewijzing}`);
  return taken;
}

/**
 * R-046 Een gesloten dossier gaat niet vanzelf weer open. Komt er toch nog een antwoord van de aanbieder binnen, dan is dat één taak:
 * iemand moet het lezen. Andere taken heeft een gesloten dossier niet.
 * Aantallen en geen tijdstippen: de verzender werkt naast het sluiten, en een antwoord draagt het tijdstip waarop zijn ronde begon.
 */
export function takenNaSluiten(
  /** Hoeveel antwoorden van de aanbieder er nu zijn; dat aantal wordt nooit kleiner. */
  retouren: number,
  /** Hoeveel er waren bij het sluiten, en bij elke keer dat de consulent deze taak afsloot. */
  gezien: readonly number[],
): Jeugdtaak[] {
  return retouren > Math.max(0, ...gezien) ? ['retourbericht na sluiten'] : [];
}
