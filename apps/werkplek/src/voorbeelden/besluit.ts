import { type Besluit, besluitSchema } from '../bff/besluit';
import { afwijzing, conceptVolledig, nietBehandelen, reactieVastgelegd, zonderEinddatum } from './beschikking';

// Voorbeelden van één zaak voor de toetser of de besluitvormer, zoals de BFF ze geeft (`GET /api/besluiten/:aanvraag`,
// R-029): de aanvraag, het laatst verstrekte verslag en het concept, zonder namen van medewerkers. Alleen synthetisch.
// `voorbeelden.test.ts` haalt elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = besluitSchema;

if (conceptVolledig.concept === null) throw new Error('Het voorbeeld conceptVolledig heeft geen concept');

export const besluitWachtOpToets: Besluit = {
  zaaknummer: '2026-000006',
  aanvraag: conceptVolledig.aanvraag,
  stand: 'wacht op toets',
  aanbod: conceptVolledig.aanbod,
  vast: conceptVolledig.vast,
  concept: conceptVolledig.concept,
  openCorrectieverzoeken: 0,
  kanaal: null,
  reactieverzoeken: [],
  aanvulling: null,
  verslag: {
    versie: 1,
    verstrektOp: '2026-11-12T10:15:00.000Z',
    onderwerpen: [
      {
        letter: 'a',
        inhoud: 'Synthetisch: mevrouw kan het huis niet meer zelf schoonhouden sinds haar heupoperatie.',
        nietVanToepassingReden: null,
        herkomst: 'gesprek met de inwoner',
      },
      { letter: 'b', inhoud: null, nietVanToepassingReden: 'Synthetisch: er is geen mantelzorger.', herkomst: null },
      { letter: 'c', inhoud: null, nietVanToepassingReden: null, herkomst: null },
    ],
  },
};

export const besluitWachtOpVaststellen: Besluit = {
  ...besluitWachtOpToets,
  stand: 'wacht op vaststellen',
  kanaal: 'portaal',
};

/** De inwoner stemde niet in met berichten via het portaal: na het vaststellen gaat de beschikking per post. */
export const besluitZonderInstemming: Besluit = { ...besluitWachtOpVaststellen, kanaal: 'post' };

/** De inwoner vroeg om een correctie van het verslag, en de consulent handelde dat nog niet af (R-017). */
export const besluitMetCorrectieverzoek: Besluit = { ...besluitWachtOpToets, openCorrectieverzoeken: 1 };
export const vaststellenMetCorrectieverzoek: Besluit = { ...besluitWachtOpVaststellen, openCorrectieverzoeken: 1 };

/** Zonder verstrekt verslag bij de melding. */
export const besluitZonderVerslag: Besluit = { ...besluitWachtOpVaststellen, verslag: null };

/** De gemeente koppelde nog geen product en aanbieder aan de voorziening (R-031). */
export const besluitZonderAanbod: Besluit = { ...besluitWachtOpVaststellen, aanbod: null };

/** Een aanvraag buiten de feestdagentabel (#505): de uiterste beslisdatum is onbekend. */
export const besluitZonderEinddatum: Besluit = {
  ...besluitWachtOpVaststellen,
  aanvraag: zonderEinddatum.aanvraag,
  vast: zonderEinddatum.vast,
};

if (afwijzing.concept === null || reactieVastgelegd.concept === null || nietBehandelen.concept === null)
  throw new Error('Een afwijzing heeft een concept');

/** Een afwijzing om te toetsen (R-088): met gronden, zonder aanbieder. */
export const afwijzingWachtOpToets: Besluit = {
  ...besluitWachtOpToets,
  aanbod: null,
  vast: afwijzing.vast,
  concept: afwijzing.concept,
};

/** Een afwijzing waarop de inwoner eerst reageerde (R-089): de besluitvormer leest de reactie. */
export const afwijzingMetReactie: Besluit = {
  ...besluitWachtOpVaststellen,
  aanbod: null,
  aanvraag: reactieVastgelegd.aanvraag,
  vast: reactieVastgelegd.vast,
  concept: reactieVastgelegd.concept,
  reactieverzoeken: reactieVastgelegd.reactieverzoeken,
};

/** Voorgesteld is de aanvraag niet te behandelen (R-090): dat besluit heeft een eigen laatste dag. */
export const nietBehandelenWachtOpVaststellen: Besluit = {
  ...besluitWachtOpVaststellen,
  aanbod: null,
  aanvraag: nietBehandelen.aanvraag,
  vast: nietBehandelen.vast,
  concept: nietBehandelen.concept,
  aanvulling: nietBehandelen.aanvulling,
};
