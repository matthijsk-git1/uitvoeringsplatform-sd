import { type Jeugdaanvraag, jeugdaanvraagSchema } from '../bff';
import { jeugdhulpAangevraagd } from './jeugdhulp-aangevraagd';
import { eenKind } from './kinderen';

// Eén eigen aanvraag voor jeugdhulp (`GET /api/portaal/jeugd/aanvragen/:id`, R-039).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = jeugdaanvraagSchema;

const { datumVanOntvangst, beslissing, vertrouwenspersoon, acuteNood } = jeugdhulpAangevraagd.ontvangstbevestiging;

export const jeugdaanvraag: Jeugdaanvraag = {
  id: jeugdhulpAangevraagd.id,
  zaaknummer: jeugdhulpAangevraagd.zaaknummer,
  voornaam: eenKind[0]?.voornaam ?? '',
  voorziening: 'ambulante jeugdhulp',
  datumVanOntvangst,
  beslissing: { ...beslissing, staatStil: false },
  besluit: null,
  intrekking: null,
  hulpvraag: 'Mijn kind slaapt slecht en wil niet naar school. (synthetisch)',
  instemmingPortaal: true,
  kanNogInstemmen: false,
  vertrouwenspersoon,
  acuteNood,
};

/** Aangevraagd zonder in te stemmen met berichten via het portaal: dat kan nog tot het besluit is vastgesteld. */
export const jeugdaanvraagZonderInstemming: Jeugdaanvraag = {
  ...jeugdaanvraag,
  instemmingPortaal: false,
  kanNogInstemmen: true,
};

/** Het besluit staat vast en moet nog op de post: instemmen kan niet meer. */
export const jeugdaanvraagTeLaatVoorInstemmen: Jeugdaanvraag = { ...jeugdaanvraag, instemmingPortaal: false };

/** Het besluit is bekendgemaakt (R-043): de dag, en het bericht waar het in staat. */
export const jeugdaanvraagMetBesluit: Jeugdaanvraag = {
  ...jeugdaanvraag,
  besluit: { dagtekening: '2026-12-14', bericht: 'JB-2', verzondenOp: null },
};

/** Zonder instemming met berichten via het portaal: het besluit ging per post. */
export const jeugdaanvraagBesluitPerPost: Jeugdaanvraag = {
  ...jeugdaanvraag,
  instemmingPortaal: false,
  besluit: { dagtekening: '2026-12-14', bericht: null, verzondenOp: '2026-12-15' },
};

/** De ouder trok de aanvraag in; de bevestiging staat bij de berichten (R-049). */
export const jeugdaanvraagIngetrokken: Jeugdaanvraag = {
  ...jeugdaanvraag,
  intrekking: { ingetrokkenOp: '2026-11-27', bericht: 'JB-3' },
};

/** Ingetrokken zonder instemming met het portaal: de bevestiging komt per brief (R-049). */
export const jeugdaanvraagIngetrokkenPerPost: Jeugdaanvraag = {
  ...jeugdaanvraag,
  instemmingPortaal: false,
  intrekking: { ingetrokkenOp: '2026-11-27', bericht: null },
};

/** De gemeente vroeg om een aanvulling en wacht (R-094): er is nog geen uiterste beslisdatum. */
export const jeugdaanvraagWachtOpAanvulling: Jeugdaanvraag = {
  ...jeugdaanvraag,
  beslissing: {
    einddatum: null,
    uitleg:
      'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 24 november 2026. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    staatStil: true,
  },
};
