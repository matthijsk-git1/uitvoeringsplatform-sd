import { type JeugdbesluitTerVaststelling, jeugdbesluitTerVaststellingSchema } from '../bff/jeugdbesluit';
import { volledigeBeoordeling } from './jeugdbeoordeling';
import {
  afwijzendJeugdbesluit,
  bekendgemaaktNaVerwijzing,
  conceptJeugdbesluit,
  conceptNaVerwijzing,
  jeugdaanvraagNietBehandelen,
  reactieVanDeOuderVastgelegd,
} from './jeugdbesluit';
import {
  jeugdzaakMetBezwaar,
  jeugdzaakMetWoonplaats,
  jeugdzaakNaVerwijzingGetoetst,
  jeugdzaakZonderBezwaar,
} from './jeugdzaak';

// Eén besluit zoals de jeugdbesluitvormer het leest (`GET /api/jeugd/besluiten/:id`, R-043 van jeugd). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = jeugdbesluitTerVaststellingSchema;

const { id, zaaknummer, voorziening, datumVanOntvangst, beslissing, aanvrager, gezag, andereOuder } =
  jeugdzaakZonderBezwaar;
const { motivering, ingangsdatum, einddatum, omvang, redenNietViaBerichtenverkeer, vast } = conceptJeugdbesluit;
const { hulpvraag, problemen, nodigeHulp, eigenMogelijkheden, andereWet, betrokkenheidKind, verantwoordelijke } =
  volledigeBeoordeling;

/** Gezamenlijk gezag, en vastgelegd dat er geen bezwaar is gebleken: vaststellen kan. */
export const terVaststelling: JeugdbesluitTerVaststelling = {
  id,
  zaaknummer,
  voorziening,
  datumVanOntvangst,
  beslissing,
  versie: conceptJeugdbesluit.versie,
  beoordelingsversie: volledigeBeoordeling.versie,
  reactieverzoeken: [],
  aanvulling: null,
  concept: {
    uitkomst: 'toekenning',
    afwijzing: null,
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    motivering,
    ingangsdatum,
    einddatum,
    omvang,
    redenNietViaBerichtenverkeer,
  },
  vast,
  beoordeling: {
    hulpvraag,
    problemen,
    nodigeHulp,
    eigenMogelijkheden,
    andereWet,
    betrokkenheidKind,
    verantwoordelijke,
  },
  kind: { naam: 'Kai Synthetisch', leeftijd: 7 },
  aanvrager,
  verwijzing: null,
  gezag,
  andereOuder,
  woonplaats: jeugdzaakMetWoonplaats.woonplaats,
  kanaal: 'portaal',
  houdtTegen: null,
};

/** Na het aanbieden kwam er bezwaar van de andere ouder. */
export const terVaststellingMetBezwaar: JeugdbesluitTerVaststelling = {
  ...terVaststelling,
  andereOuder: jeugdzaakMetBezwaar.andereOuder,
  houdtTegen: 'bezwaar van de andere ouder',
};

/** De consulent koos ervoor geen bericht naar de aanbieder te sturen (R-044). */
export const terVaststellingZonderBericht: JeugdbesluitTerVaststelling = {
  ...terVaststelling,
  concept: { ...terVaststelling.concept, redenNietViaBerichtenverkeer: 'Het adres moet geheim blijven. (synthetisch)' },
};

/** De ouder stemde niet in met berichten via het portaal. */
export const terVaststellingPerPost: JeugdbesluitTerVaststelling = { ...terVaststelling, kanaal: 'post' };

/** Het kind is twaalf geworden: het portaal is dicht voor de ouder, ook al stemde die in (R-039). */
export const terVaststellingNaTwaalf: JeugdbesluitTerVaststelling = {
  ...terVaststellingPerPost,
  kind: { naam: 'Kai Synthetisch', leeftijd: 12 },
};

/** Een afwijzing (R-093): zonder aanbieder en toewijzing. De ouder reageerde eerst (R-094). */
export const afwijzingTerVaststelling: JeugdbesluitTerVaststelling = {
  ...terVaststelling,
  concept: {
    ...terVaststelling.concept,
    uitkomst: 'afwijzing',
    afwijzing: afwijzendJeugdbesluit.afwijzing && {
      ...afwijzendJeugdbesluit.afwijzing,
      steuntOpAfwijkendeGegevens: true,
    },
    aanbieder: null,
    motivering: afwijzendJeugdbesluit.motivering,
    ingangsdatum: null,
    einddatum: null,
    omvang: afwijzendJeugdbesluit.omvang,
  },
  reactieverzoeken: reactieVanDeOuderVastgelegd.reactieverzoeken,
  vast: afwijzendJeugdbesluit.vast,
};

/** Voorgesteld is de aanvraag niet te behandelen (R-094): de beoordeling kan dan nog leeg zijn. */
export const nietBehandelenTerVaststelling: JeugdbesluitTerVaststelling = {
  ...terVaststelling,
  beslissing: jeugdaanvraagNietBehandelen.beslissing,
  concept: {
    ...terVaststelling.concept,
    uitkomst: 'niet behandelen',
    aanbieder: null,
    motivering: jeugdaanvraagNietBehandelen.motivering,
    ingangsdatum: null,
    einddatum: null,
    omvang: jeugdaanvraagNietBehandelen.omvang,
  },
  aanvulling: jeugdaanvraagNietBehandelen.aanvulling,
  vast: jeugdaanvraagNietBehandelen.vast,
};

const { verwijzing: verwezen } = jeugdzaakNaVerwijzingGetoetst;
if (verwezen === null) throw new Error('Het voorbeeld van een verwijzing ontbreekt');

const leeg = {
  hulpvraag: '',
  problemen: '',
  nodigeHulp: '',
  eigenMogelijkheden: '',
  andereWet: '',
  betrokkenheidKind: '',
  verantwoordelijke: '',
};

/** Na een verwijzing (R-113, R-114): de toets in de plaats van de beoordeling, en een voorstel dat afwijkt van wat is gevraagd. */
export const naVerwijzingTerVaststelling: JeugdbesluitTerVaststelling = {
  ...terVaststelling,
  datumVanOntvangst: jeugdzaakNaVerwijzingGetoetst.datumVanOntvangst,
  beslissing: jeugdzaakNaVerwijzingGetoetst.beslissing,
  versie: 1,
  beoordelingsversie: 1,
  beoordeling: leeg,
  concept: {
    ...terVaststelling.concept,
    ingangsdatum: '2027-03-22',
    einddatum: '2027-09-19',
    omvang: bekendgemaaktNaVerwijzing.omvang,
    motivering: bekendgemaaktNaVerwijzing.besluit?.motivering ?? null,
  },
  vast: conceptNaVerwijzing.vast,
  aanvrager: null,
  gezag: jeugdzaakNaVerwijzingGetoetst.gezag,
  andereOuder: jeugdzaakNaVerwijzingGetoetst.andereOuder,
  verwijzing: {
    verwijzer: 'huisarts',
    gevraagd: verwezen.gevraagd,
    afwijking: 'De aanbieder vroeg om 2 uur per week.',
    toets: {
      verwijzing: true,
      verwijzingToelichting: 'De brief van de huisarts zit bij de documenten. (synthetisch)',
      contract: true,
      contractToelichting: null,
      woonplaatsToelichting: null,
    },
    gezagsdragers: ['Olga Synthetisch', 'Pim Synthetisch'],
  },
  kanaal: 'post',
};
