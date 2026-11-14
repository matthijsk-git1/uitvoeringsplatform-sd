import { type NietOvergenomen, nietOvergenomenSchema } from '../bff/verslag';

// Voorbeelden van het antwoord op een correctie niet overnemen
// (`POST /api/meldingen/:id/verslag/correcties/:c/niet-overnemen`, R-017). Alleen synthetisch. De componenttests en het
// schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is
// een voorbeeld.

export const schema = nietOvergenomenSchema;

/** Het verzoek CV-2 niet overgenomen, met de uitleg zoals de API hem bewaarde (zonder spaties aan begin en eind). */
export const nietOvergenomen: NietOvergenomen = {
  correctieverzoek: 'CV-2',
  status: 'niet overgenomen',
  uitleg: 'Synthetisch: in het gesprek ging het over de winkel om de hoek, niet over de markt.',
};
