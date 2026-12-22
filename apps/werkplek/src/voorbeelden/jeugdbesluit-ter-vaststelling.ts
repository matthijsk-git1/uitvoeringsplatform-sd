import { type JeugdbesluitTerVaststelling, jeugdbesluitTerVaststellingSchema } from '../bff/jeugdbesluit';
import { volledigeBeoordeling } from './jeugdbeoordeling';
import { conceptJeugdbesluit } from './jeugdbesluit';
import { jeugdzaakMetBezwaar, jeugdzaakMetWoonplaats, jeugdzaakZonderBezwaar } from './jeugdzaak';

// Eén besluit zoals de jeugdbesluitvormer het leest (`GET /api/jeugd/besluiten/:id`, R-043 van jeugd). Alleen synthetisch. Elke
// andere export dan `schema` is een voorbeeld.

export const schema = jeugdbesluitTerVaststellingSchema;

const { id, voorziening, datumVanOntvangst, beslissing, kind, aanvrager, gezag, andereOuder } = jeugdzaakZonderBezwaar;
const { motivering, ingangsdatum, einddatum, omvang, vast } = conceptJeugdbesluit;
const { hulpvraag, problemen, nodigeHulp, eigenMogelijkheden, andereWet, betrokkenheidKind, verantwoordelijke } =
  volledigeBeoordeling;

/** Gezamenlijk gezag, en vastgelegd dat er geen bezwaar is gebleken: vaststellen kan. */
export const terVaststelling: JeugdbesluitTerVaststelling = {
  id,
  voorziening,
  datumVanOntvangst,
  beslissing,
  versie: conceptJeugdbesluit.versie,
  beoordelingsversie: volledigeBeoordeling.versie,
  concept: { aanbieder: 'Jeugdhulp De Vlinder (synthetisch)', motivering, ingangsdatum, einddatum, omvang },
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
  kind,
  aanvrager,
  gezag,
  andereOuder,
  woonplaats: jeugdzaakMetWoonplaats.woonplaats,
  houdtTegen: null,
};

/** Na het aanbieden kwam er bezwaar van de andere ouder. */
export const terVaststellingMetBezwaar: JeugdbesluitTerVaststelling = {
  ...terVaststelling,
  andereOuder: jeugdzaakMetBezwaar.andereOuder,
  houdtTegen: 'bezwaar van de andere ouder',
};
