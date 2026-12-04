import { type BerichtInDeLijst, berichtenSchema } from '../bff';
import { ontvangstbevestiging, voorkeurOpnieuwInstellen } from './bericht';

// De berichten van de gemeente (`GET /api/portaal/berichten`, R-021).
// Alleen synthetisch, met vaste datums. De componenttests (`../App.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = berichtenSchema;

const inDeLijst = ({ id, melding, soort, toegankelijkOp }: typeof ontvangstbevestiging): BerichtInDeLijst => ({
  id,
  melding,
  soort,
  toegankelijkOp,
});

export const berichten: BerichtInDeLijst[] = [inDeLijst(ontvangstbevestiging)];

/** Na een herstel uit een back-up: ook het bericht om de keuze voor e-mail opnieuw in te stellen (KG9). */
export const berichtenNaHerstel: BerichtInDeLijst[] = [
  {
    id: voorkeurOpnieuwInstellen.id,
    melding: null,
    soort: 'voorkeur opnieuw instellen',
    toegankelijkOp: voorkeurOpnieuwInstellen.toegankelijkOp,
  },
  inDeLijst(ontvangstbevestiging),
];

export const geenBerichten: BerichtInDeLijst[] = [];
