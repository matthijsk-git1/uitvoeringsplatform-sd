import { LETTERS, type Onderwerp } from './verslag.js';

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

/** Verandert er iets aan de zeven onderwerpen: inhoud, reden of herkomst? */
export function verschiltVan(
  nieuw: readonly Onderwerp[],
  vorige: readonly Pick<Onderwerp, 'letter' | 'inhoud' | 'nietVanToepassingReden' | 'herkomst'>[],
): boolean {
  const per = new Map(vorige.map((o) => [o.letter, o]));
  const nieuwPer = new Map(nieuw.map((o) => [o.letter, o]));
  return LETTERS.some((letter) => {
    const a = nieuwPer.get(letter);
    const b = per.get(letter);
    return (
      (a?.inhoud ?? null) !== (b?.inhoud ?? null) ||
      (a?.nietVanToepassingReden ?? null) !== (b?.nietVanToepassingReden ?? null) ||
      (a?.herkomst ?? null) !== (b?.herkomst ?? null)
    );
  });
}
