import { DOELEN, type Doel } from '../../autorisatie/domain/doel.js';
import { DOELEN_PER_ROL, type Rol } from '../../autorisatie/domain/rol-doel.js';

// R-024 Wie zag mijn gegevens (docs/context/wmo-melding/regels.md). Datum en doel van elke raadpleging:
// B-019 dictum 1 en 2, B-020 art. 15 lid 1. De rol zonder naam, de samenvatting per dag en wat niet getoond
// wordt: eigen productregel [P], besluiten WZ1 tot en met WZ12 (Matthijs, 2026-12-07) in
// docs/ontwerp/plan-wie-zag-mijn-gegevens.md. ADR-0036: alles wordt afgeleid uit de audit, zonder kolom.
// Ook voor bijzondere bijstand (R-072 in docs/context/inkomen/regels.md; ADR-0036, aanvulling 2026-12-29) en voor jeugdhulp die een ouder aanvroeg (R-037
// en R-039 in docs/context/jeugd/regels.md; ADR-0036, aanvulling 2026-12-30).

/** Eén auditregel die over de inwoner gaat, zoals de adapter hem vindt (alleen interne ID's). */
export interface Auditspoor {
  /** ISO-tijdstip met tijdzone. */
  readonly tijdstip: string;
  readonly actor: string;
  /** medewerker | persoon | systeem | inlog | beheer (ADR-0025). */
  readonly actortype: string;
  readonly handeling: string;
  /** Een doel uit de gesloten lijst, of een ouder doel of dat van een beheerscript (R-005). */
  readonly doel: string;
  readonly objecttype: string;
  /** De melding waar de regel bij hoort, als die er is. */
  readonly melding: { readonly id: string; readonly meldingsdatum: string } | null;
  /** De rol van de inwoner in die melding; null zonder melding. */
  readonly rolInZaak: 'cliënt' | 'melder namens' | null;
  /** De aanvraag voor bijzondere bijstand waar de regel bij hoort (R-072 van inkomen); de datum van ontvangst als JJJJ-MM-DD. */
  readonly bijstandsaanvraag?: { readonly id: string; readonly datum: string };
  /** De aanvraag jeugdhulp waar de regel bij hoort (V-J26), met de dag van ontvangst als JJJJ-MM-DD en de voornaam van het kind. */
  readonly jeugdaanvraag?: { readonly id: string; readonly datum: string; readonly voornaam: string };
  /**
   * De naam van de aanbieder, bij een regel op een toewijzing of een bericht voor de aanbieder (R-031 van
   * wmo-aanvraag); anders null of afwezig. Een organisatie, geen medewerker (K6).
   */
  readonly aanbieder?: string | null;
}

/** Wie de inwoner zelf is: zijn persoon (als de gemeente hem kent) en de inlog van nu. */
export interface Zelf {
  readonly persoon: string | null;
  readonly inlog: string;
}

/** De rollen van medewerkers in de lijst, zonder naam. */
export const MEDEWERKERSROLLEN = [
  'consulent',
  'teamleider',
  // Wie het besluit controleert en wie het neemt (R-029, R-030).
  'toetser',
  'besluitvormer',
  // Bijzondere bijstand (R-072 van inkomen).
  'inkomensconsulent',
  'inkomensteamleider',
  'inkomensbesluitvormer',
  'uitkeringsadministrateur',
  // Jeugdhulp (R-041 van jeugd).
  'jeugdconsulent',
  'jeugdteamleider',
  'jeugdbesluitvormer',
] as const satisfies readonly Rol[];

export type RolInLijst = (typeof MEDEWERKERSROLLEN)[number] | 'automatisch' | 'beheer' | 'melder namens' | 'overig';
// `verstrekt`: de gegevens gingen naar een ontvanger buiten de gemeente (R-031 van wmo-aanvraag; B-020 art. 15 lid 1
// onder c: de ontvangers). [P] Een eigen woord, omdat het geen bekijken of vastleggen door de gemeente is.
export type Wat = 'bekeken' | 'vastgelegd' | 'verstrekt';

/** De handeling waarmee de ketenverzender een bericht aan de aanbieder gaf (R-031; alleen bij `aangenomen`). */
const VERSTREKKEN_AAN_AANBIEDER = 'verstrekken aan aanbieder';

/** Eén regel op het scherm: per dag, rol, wat, doel en zaak samengevat (WZ2 C). Geen ID, naam, team of tijd. */
export interface Raadpleging {
  readonly datum: string;
  readonly rol: RolInLijst;
  readonly wat: Wat;
  readonly doel: string;
  readonly aantal: number;
  readonly meldingsdatum: string | null;
  /** Alleen bij `verstrekt`: de naam van de aanbieder die de gegevens kreeg (R-031, K6). Anders is het veld er niet. */
  readonly aanbieder?: string;
  /** Alleen bij bijzondere bijstand: de datum van ontvangst van de aanvraag. Anders is het veld er niet. */
  readonly bijstandsaanvraagdatum?: string;
  /** Alleen bij jeugdhulp: de datum van ontvangst van de aanvraag, en de voornaam van het kind. Anders zijn de velden er niet. */
  readonly jeugdaanvraagdatum?: string;
  readonly voornaam?: string;
}

/** De teksten per doel na "Waarvoor:" (WZ9, vastgesteld door Matthijs op 2026-12-07). */
export const DOEL_TEKST: Readonly<Record<Doel, string>> = {
  onderzoek: 'het onderzoek naar uw situatie',
  'besluit voorbereiden': 'een besluit op uw aanvraag voorbereiden',
  // De doelen van stap 8 (ADR-0037, optie 6A). [P] Voorstel; Matthijs stelt de teksten vast (WZ9).
  'besluit toetsen': 'het besluit op uw aanvraag controleren',
  'besluit nemen': 'het besluit op uw aanvraag nemen',
  'aanvraag doen': 'een aanvraag doen',
  'termijnen bewaken': 'bewaken dat uw melding op tijd wordt behandeld, zonder de inhoud',
  'werk verdelen': 'uw melding aan een consulent toewijzen',
  // Het doel van stap 10 (ADR-0041, optie 2A). [P] Voorstel; Matthijs stelt de tekst vast (WZ9).
  'bewaartermijn bewaken': 'nagaan of de bewaartermijn van uw gegevens voorbij is, zonder de inhoud',
  'persoon koppelen': 'vaststellen wie u bent, met uw BSN',
  'levering door aanbieder': 'uw gegevens aan de zorgaanbieder geven die de voorziening levert',
  'eigen zaak volgen': 'uw eigen zaak volgen',
  melden: 'een melding namens u doen',
  'eigen melding volgen': 'een melding volgen die namens u is gedaan',
  'reageren op eigen zaak': 'reageren op het verslag',
  'persoonlijk plan indienen': 'een persoonlijk plan indienen',
  'contact vastleggen': 'uw contact met de gemeente vastleggen',
  'melding ontvangen': 'uw melding vastleggen',
  'kennisgeving sturen': 'u per e-mail laten weten dat er een bericht voor u klaarstaat',
  'afstemmen met ander domein': 'afstemmen met een andere afdeling, met uw toestemming',
  // De doelen van Jeugd (R-037, R-039 in docs/context/jeugd/regels.md). [P] Voorstel; Matthijs stelt de teksten vast (WZ9).
  'jeugdhulp aanvragen': 'jeugdhulp aanvragen voor een kind',
  'jeugd zaak volgen': 'een aanvraag voor een kind volgen',
  // De doelen van de medewerkers van Jeugd (R-041 van jeugd). [P] Idem.
  'jeugdhulp beoordelen': 'een aanvraag voor jeugdhulp beoordelen',
  'jeugd werk verdelen': 'een aanvraag voor jeugdhulp aan een consulent toewijzen, zonder de inhoud',
  'jeugdbesluit nemen': 'een besluit over jeugdhulp nemen',
  'jeugdhulp laten leveren': 'de aanbieder laten weten welke jeugdhulp is toegekend',
  // De doelen van Inkomen (R-072 van inkomen). [P] Idem. Alleen Inkomen zelf leest deze regels (ADR-0050, migratie 0086).
  'bijstand aanvragen': 'bijzondere bijstand aanvragen',
  'bijstand zaak volgen': 'uw eigen aanvragen bijzondere bijstand volgen',
  'bijstand toestemming geven': 'als partner antwoorden op een aanvraag voor bijzondere bijstand',
  'bijstand beoordelen': 'een aanvraag voor bijzondere bijstand beoordelen',
  'bijstandsaanvraag aannemen': 'een aanvraag voor bijzondere bijstand invoeren die op papier binnenkwam',
  'bijstandsaanvraag aannemen als teamleider':
    'een aanvraag voor bijzondere bijstand invoeren die op papier binnenkwam',
  'inkomen werk verdelen': 'een aanvraag voor bijzondere bijstand aan een consulent toewijzen, zonder de inhoud',
  'inkomensbesluit nemen': 'een besluit over bijzondere bijstand nemen',
  'bijstand betalen': 'bijzondere bijstand betalen',
  'bewaartermijn inkomen bewaken':
    'nagaan of de bewaartermijn van een dossier bijzondere bijstand voorbij is, zonder de inhoud',
  'berekeningen narekenen': 'nagaan of een berekening van bijzondere bijstand nog klopt',
  // De doelen van beheer (R-023, ADR-0035, BH7). Voorstel van spoor 9; Matthijs stelt de teksten vast (WZ9). De
  // regels van `toegang inrichten` gaan over teams en medewerkers en zijn niet naar een inwoner te herleiden.
  'toegang inrichten': 'vastleggen welke medewerkers in welk team werken',
  // R-050, ADR-0051: gaat over de inrichting en is niet naar een inwoner te herleiden. [P] Voorstel, zoals hierboven.
  'inrichting beheren': 'de instellingen van de gemeente beheren',
  // R-079: hetzelfde, voor wie een voorstel beoordeelt.
  'inrichting goedkeuren': 'een wijziging van de instellingen van de gemeente beoordelen',
  'gegevens veiligstellen': 'een reservekopie maken van de gegevens, of ze daaruit terugzetten',
};

const BEKENDE_DOELEN: ReadonlySet<string> = new Set(DOELEN.map((d) => d.code));

/**
 * De tekst bij een doel. Tot 2026-12-07 schreven de beheerscripts een doel buiten de lijst (`herstel uit …`,
 * `back-up naar …`); die auditregels blijven zo (R-005). Sindsdien `gegevens veiligstellen` (ADR-0035, BH7).
 */
export function tekstVoorDoel(doel: string): string {
  if (BEKENDE_DOELEN.has(doel)) return DOEL_TEKST[doel as Doel];
  if (doel.startsWith('herstel uit ')) return 'gegevens terugzetten uit een reservekopie';
  if (doel.startsWith('back-up naar ')) return 'een reservekopie maken van alle gegevens';
  return 'overig';
}

/**
 * De rol volgt uit het doel: bij een toegestane handeling van een medewerker hoort elk doel bij precies één rol
 * (DOELEN_PER_ROL, R-005). Bij een weigering geldt dat niet; die wordt niet getoond (WZ4 A).
 */
export function rolInLijst(spoor: Auditspoor): RolInLijst {
  switch (spoor.actortype) {
    case 'medewerker':
      for (const rol of MEDEWERKERSROLLEN) {
        if ((DOELEN_PER_ROL[rol] as readonly string[]).includes(spoor.doel)) return rol;
      }
      return 'overig';
    case 'systeem':
      return 'automatisch';
    case 'beheer':
      return 'beheer';
    case 'persoon':
      // Een andere persoon die een melding deed voor deze inwoner: de melder namens (WZ10 A), zonder naam.
      return spoor.doel === 'melden' ? 'melder namens' : 'overig';
    default:
      return 'overig';
  }
}

/**
 * Een brief openen toont wat er al vastligt (R-030 van wmo-aanvraag; R-049 en R-094 t/m R-096 van jeugd). Een proefberekening bewaart niets, en narekenen wijzigt de
 * berekening niet (R-067 van inkomen).
 */
const BEKIJKEN: readonly string[] = [
  'raadplegen',
  'brief openen',
  'intrekkingsbrief openen',
  'reactiebrief openen',
  'aanvulbrief openen',
  'eindebrief openen',
  'proefberekenen',
  'narekenen geeft iets anders',
];

/** Het financiële systeem weigerde een betaling (R-069 van inkomen). Iedereen die mocht, deed zijn werk: geen geweigerde toegang. */
const BETALING_GEWEIGERD = 'stand geweigerd';

/** "bekeken" bij raadplegen, "verstrekt" bij een bericht aan de aanbieder (R-031), anders "vastgelegd" (WZ3 B). */
export function watGebeurde(handeling: string): Wat {
  if (BEKIJKEN.includes(handeling)) return 'bekeken';
  return handeling === VERSTREKKEN_AAN_AANBIEDER ? 'verstrekt' : 'vastgelegd';
}

function isEigen(spoor: Auditspoor, zelf: Zelf): boolean {
  if (spoor.actortype === 'inlog') return spoor.actor === zelf.inlog;
  if (spoor.actortype === 'persoon') return zelf.persoon !== null && spoor.actor === zelf.persoon;
  return false;
}

const JEUGDDOELEN: ReadonlySet<string> = new Set(DOELEN.filter((d) => d.domein === 'jeugd').map((d) => d.code));

/**
 * Wat een ander in het portaal over een kind deed: een ouder die zijn kinderen bekijkt, schrijft een regel met het kind als object. Logt het kind zelf in, dan
 * zou het aan die regel zien dat een ouder keek (R-037 en R-039 van jeugd; V-J26).
 */
const isVanEenAndereOuder = (spoor: Auditspoor): boolean =>
  (spoor.actortype === 'persoon' || spoor.actortype === 'inlog') && JEUGDDOELEN.has(spoor.doel);

/** Wat de inwoner te zien krijgt (WZ4 A, WZ5 A, WZ7 B, WZ10 A). */
export function isGetoond(spoor: Auditspoor, zelf: Zelf): boolean {
  if (spoor.handeling.endsWith(' geweigerd') && spoor.handeling !== BETALING_GEWEIGERD) return false;
  if (spoor.handeling.endsWith(' bezet')) return false;
  // Een poging die mislukte (een transportfout, R-033): er is niets verstrekt.
  if (spoor.handeling.endsWith(' mislukt')) return false;
  // Het begin van een poging (AUD-044): dezelfde verstrekking staat er al als ze lukte. [P] Bleef de uitkomst onbekend, dan staat de
  // verstrekking er zodra de verzender hetzelfde bericht weer aanbood en de aanbieder het aannam.
  if (spoor.handeling === `${VERSTREKKEN_AAN_AANBIEDER} begonnen`) return false;
  // De verzender hield een bericht tegen omdat het gezag niet zeker was (R-044 van jeugd): er is niets verstrekt.
  if (spoor.handeling === `${VERSTREKKEN_AAN_AANBIEDER} tegengehouden`) return false;
  if (isEigen(spoor, zelf) || isVanEenAndereOuder(spoor)) return false;
  if (spoor.objecttype === 'database') return false;
  if (spoor.rolInZaak === 'melder namens') return false;
  return true;
}

const NEDERLANDSE_DATUM = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** De kalenderdatum in Nederlandse tijd van een ISO-tijdstip. */
export function datumInNederland(tijdstip: string): string {
  const moment = new Date(tijdstip);
  if (Number.isNaN(moment.getTime())) throw new Error(`Ongeldig tijdstip: ${JSON.stringify(tijdstip)}`);
  return NEDERLANDSE_DATUM.format(moment);
}

/**
 * Per dag samengevat, de nieuwste dag eerst; binnen een dag de groep met de laatste regel eerst (WZ2 C).
 * Een groep is datum, rol, wat, doel, de melding of de aanvraag, en (bij een verstrekking) de aanbieder.
 */
export function samenvatten(sporen: readonly Auditspoor[], zelf: Zelf): Raadpleging[] {
  const groepen = new Map<string, { regel: Raadpleging; laatste: number }>();
  for (const spoor of sporen) {
    if (!isGetoond(spoor, zelf)) continue;
    const datum = datumInNederland(spoor.tijdstip);
    const rol = rolInLijst(spoor);
    const wat = watGebeurde(spoor.handeling);
    const doel = tekstVoorDoel(spoor.doel);
    const moment = new Date(spoor.tijdstip).getTime();
    // De naam van de aanbieder alleen bij de verstrekking zelf (GC-170).
    const aanbieder = wat === 'verstrekt' ? (spoor.aanbieder ?? undefined) : undefined;
    const zaak = [spoor.melding?.id ?? null, spoor.bijstandsaanvraag?.id ?? null, spoor.jeugdaanvraag?.id ?? null];
    const sleutel = JSON.stringify([datum, rol, wat, doel, ...zaak, aanbieder ?? null]);
    const groep = groepen.get(sleutel);
    if (groep === undefined) {
      groepen.set(sleutel, {
        regel: {
          datum,
          rol,
          wat,
          doel,
          aantal: 1,
          meldingsdatum: spoor.melding?.meldingsdatum ?? null,
          ...(aanbieder === undefined ? {} : { aanbieder }),
          ...(spoor.bijstandsaanvraag === undefined ? {} : { bijstandsaanvraagdatum: spoor.bijstandsaanvraag.datum }),
          ...(spoor.jeugdaanvraag === undefined
            ? {}
            : { jeugdaanvraagdatum: spoor.jeugdaanvraag.datum, voornaam: spoor.jeugdaanvraag.voornaam }),
        },
        laatste: moment,
      });
    } else {
      groep.regel = { ...groep.regel, aantal: groep.regel.aantal + 1 };
      groep.laatste = Math.max(groep.laatste, moment);
    }
  }
  return [...groepen.values()]
    .sort((a, b) => (a.regel.datum === b.regel.datum ? b.laatste - a.laatste : a.regel.datum < b.regel.datum ? 1 : -1))
    .map((g) => g.regel);
}
