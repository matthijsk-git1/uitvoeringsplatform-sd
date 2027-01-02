import { type BerichtInDeLijst, berichtenSchema } from '../bff';
import {
  aanvraagIngetrokken,
  meldingDoorgestuurd,
  zaakGesloten,
  aanvullingGevraagd,
  beschikking,
  bijstandsaanvullingGevraagd,
  bijstandsbesluit,
  bijstandsontvangstbevestiging,
  jeugdaanvraagDoorgestuurd,
  jeugdaanvullingGevraagd,
  jeugdbesluit,
  jeugdontvangstbevestiging,
  jeugdreactieGevraagd,
  jeugdzaakGesloten,
  ontvangstbevestiging,
  ontvangstbevestigingAanvraag,
  reactieGevraagd,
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
  soort: Exclude<Extract<BerichtInDeLijst, { domein: 'wmo' }>['soort'], 'voorkeur opnieuw instellen'>;
  toegankelijkOp: string;
}): BerichtInDeLijst => ({
  domein: 'wmo',
  id: b.id,
  melding: b.melding,
  soort: b.soort,
  toegankelijkOp: b.toegankelijkOp,
});

export const berichten: BerichtInDeLijst[] = [inDeLijst(ontvangstbevestiging)];

/** Na een herstel uit een back-up: ook het bericht om de keuze voor e-mail opnieuw in te stellen (KG9). */
export const berichtenNaHerstel: BerichtInDeLijst[] = [
  {
    domein: 'wmo',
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

/** De gemeente vroeg om een reactie (R-089): bovenaan. */
export const berichtenMetReactievraag: BerichtInDeLijst[] = [inDeLijst(reactieGevraagd), ...berichtenMetAanvraag];

/** De gemeente vroeg om een aanvulling (R-090): bovenaan. */
export const berichtenMetAanvulvraag: BerichtInDeLijst[] = [inDeLijst(aanvullingGevraagd), ...berichtenMetAanvraag];

/** Na het intrekken van de aanvraag (R-048): ook de bevestiging, bovenaan. */
export const berichtenMetIntrekking: BerichtInDeLijst[] = [inDeLijst(aanvraagIngetrokken), ...berichtenMetAanvraag];

/** De gemeente stuurde de melding door (R-091) en sloot een andere keer de zaak (R-092): de nieuwste eerst. */
export const berichtenMetEinde: BerichtInDeLijst[] = [
  inDeLijst(zaakGesloten),
  inDeLijst(meldingDoorgestuurd),
  ...berichtenMetAanvraag,
];

/** Berichten van twee domeinen door elkaar, de nieuwste eerst (ADR-0031, aanvulling 2026-12-22). */
export const berichtenVanTweeDomeinen: BerichtInDeLijst[] = [
  ...[jeugdbesluit, jeugdontvangstbevestiging].map(({ domein, id, aanvraag, soort, toegankelijkOp }) => ({
    domein,
    id,
    aanvraag,
    soort,
    toegankelijkOp,
  })),
  inDeLijst(ontvangstbevestiging),
];

/** Ook berichten van Inkomen (R-060, R-063 en R-068 van inkomen). */
export const berichtenVanDrieDomeinen: BerichtInDeLijst[] = [
  {
    domein: bijstandsbesluit.domein,
    id: bijstandsbesluit.id,
    aanvraag: bijstandsbesluit.aanvraag,
    soort: bijstandsbesluit.soort,
    toegankelijkOp: bijstandsbesluit.toegankelijkOp,
  },
  {
    domein: bijstandsaanvullingGevraagd.domein,
    id: bijstandsaanvullingGevraagd.id,
    aanvraag: bijstandsaanvullingGevraagd.aanvraag,
    soort: bijstandsaanvullingGevraagd.soort,
    toegankelijkOp: bijstandsaanvullingGevraagd.toegankelijkOp,
  },
  {
    domein: bijstandsontvangstbevestiging.domein,
    id: bijstandsontvangstbevestiging.id,
    aanvraag: bijstandsontvangstbevestiging.aanvraag,
    soort: bijstandsontvangstbevestiging.soort,
    toegankelijkOp: bijstandsontvangstbevestiging.toegankelijkOp,
  },
  ...berichtenVanTweeDomeinen,
];

/** De gemeente sloot een zaak als dubbel (R-096 van jeugd) en stuurde een aanvraag door (R-095): de nieuwste eerst. */
export const berichtenMetJeugdeinde: BerichtInDeLijst[] = [jeugdzaakGesloten, jeugdaanvraagDoorgestuurd].map(
  ({ domein, id, aanvraag, soort, toegankelijkOp }) => ({ domein, id, aanvraag, soort, toegankelijkOp }),
);

/** De gemeente vroeg de ouder om een reactie (R-094 van jeugd). */
export const berichtenMetReactievraagJeugd: BerichtInDeLijst[] = [
  {
    domein: jeugdreactieGevraagd.domein,
    id: jeugdreactieGevraagd.id,
    aanvraag: jeugdreactieGevraagd.aanvraag,
    soort: jeugdreactieGevraagd.soort,
    toegankelijkOp: jeugdreactieGevraagd.toegankelijkOp,
  },
];

/** De gemeente vroeg de ouder om een aanvulling (R-094 van jeugd). */
export const berichtenMetAanvulvraagJeugd: BerichtInDeLijst[] = [
  {
    domein: jeugdaanvullingGevraagd.domein,
    id: jeugdaanvullingGevraagd.id,
    aanvraag: jeugdaanvullingGevraagd.aanvraag,
    soort: jeugdaanvullingGevraagd.soort,
    toegankelijkOp: jeugdaanvullingGevraagd.toegankelijkOp,
  },
];

export const geenBerichten: BerichtInDeLijst[] = [];
