// R-060, R-063 en R-070 De documenten bij een aanvraag bijzondere bijstand (docs/context/inkomen/regels.md). Tot het besluit kan het besluit van de Raad voor
// Rechtsbijstand altijd; een ander stuk alleen als de consulent erom vroeg, zodat er niets binnenkomt wat niet nodig is (B-020 art. 5 lid 1 onder c). De nota van
// de advocaat vraagt hij alleen bij twijfel [P] (U1). Na een toekenning kan een nieuw besluit van de Raad of een bewijs dat de inwoner geld terugkreeg, en na een
// ander besluit niets (V-I34; akkoord van Matthijs op 2026-12-28). Wat een document mag zijn (PDF, JPEG of PNG, hoogstens 5 MB), is voor elk domein gelijk
// (`documentinhoud/`).
// - Op een aanvraag op papier (R-097) kan iets ontbreken wat het portaal altijd vraagt: dan vraagt de consulent om een opgave. De scan van de brief zelf voegt de
//   medewerker toe die haar aanneemt.
// - Staat er een partner bij de aanvraag die nog niet antwoordde, dan kan de consulent om de getekende toestemming vragen (R-098; B-073 art. 43 lid 2 [F]).

/** Waar de consulent om kan vragen. */
export const AANVULSTUKKEN = [
  'besluit van de Raad',
  'bewijs van inkomen',
  'nota van de advocaat',
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
] as const;
export type Aanvulstuk = (typeof AANVULSTUKKEN)[number];

/** Waar de consulent alleen om kan vragen zolang het antwoord er niet is: wat op een aanvraag op papier kan ontbreken, en de toestemming van de partner. */
export const OPGAVESTUKKEN = [
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
] as const satisfies readonly Aanvulstuk[];
export type Opgavestuk = (typeof OPGAVESTUKKEN)[number];
export const isOpgave = (stuk: Aanvulstuk): stuk is Opgavestuk => OPGAVESTUKKEN.some((o) => o === stuk);

/** De scan van de brief of het formulier waarmee de inwoner aanvroeg. */
export const AANVRAAG_OP_PAPIER = 'aanvraag op papier' satisfies Inkomensdocumentsoort;

/** Wat na een toekenning kan, van de inwoner of per post. */
export const STUKKEN_NA_BESLUIT = ['besluit van de Raad', 'bewijs van teruggave'] as const;
export type StukNaBesluit = (typeof STUKKEN_NA_BESLUIT)[number];

export const INKOMENSDOCUMENTSOORTEN = [
  'besluit van de Raad',
  'bewijs van inkomen',
  'nota van de advocaat',
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
  'aanvraag op papier',
  'bewijs van teruggave',
] as const;
export type Inkomensdocumentsoort = (typeof INKOMENSDOCUMENTSOORTEN)[number];

export type Stukfout = 'stuk niet gevraagd' | 'stuk past niet bij dit besluit';

/** Wat de inwoner na het besluit op de aanvraag nog kan sturen. */
export const stukkenNa = (toegekend: boolean): readonly StukNaBesluit[] => (toegekend ? STUKKEN_NA_BESLUIT : []);

/** Waarom de inwoner dit stuk nu niet kan sturen, of null. Een besluit dat nog niet is bekendgemaakt, telt niet: de inwoner weet er nog niet van. */
export function stukfout(
  soort: Inkomensdocumentsoort,
  /** Of het besluit op de aanvraag een toekenning is; null zolang het niet is bekendgemaakt. */
  toegekend: boolean | null,
  gevraagd: readonly Inkomensdocumentsoort[],
): Stukfout | null {
  const kan: readonly Inkomensdocumentsoort[] =
    toegekend === null ? ['besluit van de Raad', ...gevraagd] : stukkenNa(toegekend);
  if (kan.includes(soort)) return null;
  return kan.length === 0 ? 'stuk past niet bij dit besluit' : 'stuk niet gevraagd';
}
