// R-006 Lijken twee personen op elkaar? (docs/context/wmo-melding/regels.md; AUD-076, ADR-0029, aanvulling 2026-12-25.)
// Bij een mogelijke dubbel zijn de achternaam en de geboortedatum al gelijk (`beslisKoppeling`). Dit bestand zegt van de rest alleen of het
// gelijk is, nooit wat er staat: zo ziet een medewerker van de andere persoon geen gegevens. Eigen productregel [P].

/** Wat na de achternaam en de geboortedatum overblijft van art. 5.2.9 lid 6 (B-001). */
export const VERGELEKEN_GEGEVENS = ['voornamen', 'postcode', 'huisnummer'] as const;

type VergelekenGegeven = (typeof VERGELEKEN_GEGEVENS)[number];

/** Van één persoon wat er vergeleken wordt. Persoonsgegevens: nooit loggen of doorgeven. */
export type TeVergelijken = Readonly<Record<VergelekenGegeven, string | null>>;

/** `onbekend`: de gemeente kent het gegeven van een van beide niet. */
export type Overeenkomst = 'gelijk' | 'verschilt' | 'onbekend';

export type Vergelijking = Readonly<Record<VergelekenGegeven, Overeenkomst>>;

const overeenkomst = (a: string | null, b: string | null): Overeenkomst =>
  a === null || b === null ? 'onbekend' : a === b ? 'gelijk' : 'verschilt';

/** "1234 ab" en "1234AB" zijn hetzelfde adres. De voornamen vergelijken we exact, zoals de achternaam (V8 is nog open). */
const adresdeel = (waarde: string | null): string | null => waarde?.replace(/\s/g, '').toUpperCase() ?? null;

export const vergelijkPersonen = (een: TeVergelijken, ander: TeVergelijken): Vergelijking => ({
  voornamen: overeenkomst(een.voornamen, ander.voornamen),
  postcode: overeenkomst(adresdeel(een.postcode), adresdeel(ander.postcode)),
  huisnummer: overeenkomst(adresdeel(een.huisnummer), adresdeel(ander.huisnummer)),
});
