import { type Letter, LETTERS, type Onderwerp } from './verslag.js';

// R-017 Correctie van het verslag (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 11, 12,
// 16 en 20; ADR-0029). De cliënt mag om correctie vragen (B-001 art. 5.3.2 [F]); een verslag dat niet
// klopt, wordt niet altijd aangepast, dus corrigeren moet eenvoudig zijn (B-025, p. 14 en 28 [F]).
// Eigen productregels [P]:
// - het verzoek blijft zoals de cliënt het indiende; de uitkomst is een eigen rij, de status wordt afgeleid;
// - `verwerkt` met een nieuwe versie, of `niet overgenomen` met uitleg; nooit zonder uitleg;
// - verwerken zonder wijziging ten opzichte van de laatste versie kan niet: dan is het niet overnemen.

export const CORRECTIESTATUSSEN = ['open', 'verwerkt', 'niet overgenomen'] as const;

export type Correctiestatus = (typeof CORRECTIESTATUSSEN)[number];

/** [P] Grens tegen misbruik, voor de tekst van de cliënt en de uitleg van de consulent. */
export const MAX_CORRECTIETEKST = 2_000;

export type Afhandeling =
  | { readonly uitkomst: 'verwerkt'; readonly nieuweVersie: number; readonly uitleg: null }
  | { readonly uitkomst: 'niet overgenomen'; readonly nieuweVersie: null; readonly uitleg: string };

/** Afgeleid: open zolang er geen afhandeling is. */
export function correctiestatus(afhandeling: Pick<Afhandeling, 'uitkomst'> | null): Correctiestatus {
  return afhandeling === null ? 'open' : afhandeling.uitkomst;
}

/**
 * Toetst een vrije tekst van de cliënt of de consulent: niet leeg na het weghalen van spaties, en niet te
 * lang. `wat` noemt het veld in de fout, zonder de tekst zelf.
 */
export function toetsCorrectietekst(
  tekst: string | undefined,
  wat: 'tekst' | 'uitleg',
): { readonly geldig: true; readonly tekst: string } | { readonly geldig: false; readonly fout: string } {
  const t = tekst?.trim() ?? '';
  if (t === '') return { geldig: false, fout: `${wat} ontbreekt` };
  if (t.length > MAX_CORRECTIETEKST) return { geldig: false, fout: `${wat} te lang` };
  return { geldig: true, tekst: t };
}

/** Wat er in een onderwerp staat: inhoud, reden van niet van toepassing en herkomst. */
export type Onderwerpinhoud = Pick<Onderwerp, 'inhoud' | 'nietVanToepassingReden' | 'herkomst'>;

/** Per onderwerp of het veranderde; bij een verandering wat er stond en wat er kwam. */
export type Onderwerpverschil =
  | { readonly letter: Letter; readonly stand: 'ongewijzigd' }
  | {
      readonly letter: Letter;
      readonly stand: 'gewijzigd';
      readonly vorige: Onderwerpinhoud;
      readonly nieuwe: Onderwerpinhoud;
    };

type MetLetter = Onderwerpinhoud & Pick<Onderwerp, 'letter'>;

const inhoudVan = (o: MetLetter | undefined): Onderwerpinhoud => ({
  inhoud: o?.inhoud ?? null,
  nietVanToepassingReden: o?.nietVanToepassingReden ?? null,
  herkomst: o?.herkomst ?? null,
});

/**
 * R-017 [P] (#273, B10): per onderwerp a tot en met g of het tussen twee versies veranderde, in inhoud, reden of
 * herkomst. Een onderwerp dat ontbreekt, is leeg. Hele onderwerpen, geen verschil per woord.
 */
export function verschillenPerOnderwerp(
  vorige: readonly MetLetter[],
  nieuwe: readonly MetLetter[],
): readonly Onderwerpverschil[] {
  const vorigePer = new Map(vorige.map((o) => [o.letter, o]));
  const nieuwePer = new Map(nieuwe.map((o) => [o.letter, o]));
  return LETTERS.map((letter): Onderwerpverschil => {
    const a = inhoudVan(vorigePer.get(letter));
    const b = inhoudVan(nieuwePer.get(letter));
    const gelijk =
      a.inhoud === b.inhoud && a.nietVanToepassingReden === b.nietVanToepassingReden && a.herkomst === b.herkomst;
    return gelijk ? { letter, stand: 'ongewijzigd' } : { letter, stand: 'gewijzigd', vorige: a, nieuwe: b };
  });
}

/** Verandert er iets aan de zeven onderwerpen: inhoud, reden of herkomst? */
export function verschiltVan(nieuw: readonly Onderwerp[], vorige: readonly MetLetter[]): boolean {
  return verschillenPerOnderwerp(vorige, nieuw).some((v) => v.stand === 'gewijzigd');
}
