import { type JeugdbesluitTerVaststelling, jeugdbesluitTerVaststellingSchema } from '../bff/jeugdbesluit';
import { volledigeBeoordeling } from './jeugdbeoordeling';
import {
  afwijzendJeugdbesluit,
  conceptJeugdbesluit,
  jeugdaanvraagNietBehandelen,
  reactieVanDeOuderVastgelegd,
} from './jeugdbesluit';
import { jeugdzaakMetBezwaar, jeugdzaakMetWoonplaats, jeugdzaakZonderBezwaar } from './jeugdzaak';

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
