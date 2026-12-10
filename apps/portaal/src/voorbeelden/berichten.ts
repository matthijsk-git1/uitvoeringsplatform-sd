import { type BerichtInDeLijst, berichtenSchema } from '../bff';
import {
  beschikking,
  ontvangstbevestiging,
  ontvangstbevestigingAanvraag,
  verslagVersie1,
  verslagVersie2,
  voorkeurOpnieuwInstellen,
} from './bericht';

// De berichten van de gemeente (`GET /api/portaal/berichten`, R-021).
// Alleen synthetisch, met vaste datums. De componenttests (`../*.test.tsx`) en het schermenboek
// (`tests/schermenboek/portaal/`) lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`. Elke
// andere export hier is een voorbeeld.

export const schema = berichtenSchema;

const inDeLijst = (b: {
  id: string;
  melding: string;
  soort: 'ontvangstbevestiging' | 'verslag' | 'ontvangstbevestiging aanvraag' | 'beschikking';
  toegankelijkOp: string;
}): BerichtInDeLijst => ({
  id: b.id,
  melding: b.melding,
  soort: b.soort,
  toegankelijkOp: b.toegankelijkOp,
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

/** Met een bericht bij elke verstrekte versie van het verslag (R-014, R-017), de nieuwste eerst. */
export const berichtenMetVerslag: BerichtInDeLijst[] = [
  inDeLijst(verslagVersie2),
  inDeLijst(verslagVersie1),
  inDeLijst(ontvangstbevestiging),
];

/** Na de aanvraag (R-025): ook de ontvangstbevestiging van de aanvraag, bovenaan. */
export const berichtenMetAanvraag: BerichtInDeLijst[] = [
  inDeLijst(ontvangstbevestigingAanvraag),
  inDeLijst(verslagVersie1),
  inDeLijst(ontvangstbevestiging),
];

/** Na het bekendmaken (R-030): ook de beschikking, bovenaan. */
export const berichtenMetBeschikking: BerichtInDeLijst[] = [inDeLijst(beschikking), ...berichtenMetAanvraag];

export const geenBerichten: BerichtInDeLijst[] = [];
