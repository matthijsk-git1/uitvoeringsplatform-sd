import { type Meldingsregel, type Werkvoorraad, type Werkvoorraadregel, werkvoorraadSchema } from '../bff/werkvoorraad';
import {
  nieuweRegel,
  regelInBehandeling,
  regelMetBeslistermijn,
  regelStaatStil,
  regelOnderzoekUitgevoerd,
  regelVandaag,
  regelVerstreken,
  regelZonderEinddatum,
} from './werkvoorraadregel';

// Voorbeelden van de werkvoorraad, zoals de BFF ze geeft (`GET /api/werkvoorraad`). Alleen synthetisch, met
// vaste datums. De componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt
// elk door `schema`. Elke andere export hier is een voorbeeld.

export const schema = werkvoorraadSchema;

const peildatum = '2026-11-16';

/** Een regel van de eigen werkvoorraad: standaard wacht ze op jou en staat er geen taak open. */
const eigen = (regel: Meldingsregel, anders: Partial<Werkvoorraadregel> = {}): Werkvoorraadregel => ({
  wachtOp: 'consulent',
  taken: [],
  ...regel,
  ...anders,
});
const nieuw = eigen(nieuweRegel);
const inBehandeling = eigen(regelInBehandeling);
/** Van een collega gekregen: de overdracht is nog een open taak (R-010). */
const verstreken = eigen(regelVerstreken, { taken: ['overdracht'] });
const vandaag = eigen(regelVandaag);
/** Het verslag is gedeeld en er is nog geen aanvraag: de inwoner is aan zet (R-004). */
const onderzoekUitgevoerd = eigen(regelOnderzoekUitgevoerd, { wachtOp: 'inwoner' });

/** Twee meldingen in de volgorde van de API: eerst de nieuwe, dan een in behandeling. */
export const werkvoorraad: Werkvoorraad = { peildatum, meldingen: [nieuw, inBehandeling] };

/**
 * Vijf meldingen, elk met een andere termijnstatus (R-002), in de volgorde van de API: op einddatum (R-003), en een
 * uitgevoerd onderzoek onderaan (besluit 9, concept V-TS2).
 */
export const werkvoorraadMetAlleTermijnstatussen: Werkvoorraad = {
  peildatum,
  meldingen: [verstreken, vandaag, nieuw, inBehandeling, onderzoekUitgevoerd],
};

/** Dezelfde 64 meldingen als in de proef van het designsysteem. Alleen M-4 verloopt vandaag. */
export const groteWerkvoorraad: Werkvoorraad = {
  peildatum,
  meldingen: [
    verstreken,
    vandaag,
    nieuw,
    ...Array.from({ length: 9 }, (_, i) => ({ ...nieuw, id: `M-${101 + i}`, zaaknummer: `2026-000${101 + i}` })),
    inBehandeling,
    ...Array.from({ length: 50 }, (_, i) => ({
      ...inBehandeling,
      id: `M-${501 + i}`,
      zaaknummer: `2026-000${501 + i}`,
    })),
    onderzoekUitgevoerd,
  ],
};

/** Eén nieuwe melding. */
export const werkvoorraadMetEenMelding: Werkvoorraad = { peildatum, meldingen: [nieuw] };

/** Eén melding waarvan de einddatum niet te bepalen is, een week na de melding. */
export const werkvoorraadZonderEinddatum: Werkvoorraad = {
  peildatum: '2027-12-13',
  meldingen: [eigen(regelZonderEinddatum)],
};

/** Niets aan jou toegewezen. */
export const legeWerkvoorraad: Werkvoorraad = { peildatum, meldingen: [] };

/** Op 23 november 2026: een melding met een aanvraag, waar de beslistermijn loopt (R-027), en een zonder. */
export const werkvoorraadMetBeslistermijn: Werkvoorraad = {
  peildatum: '2026-11-23',
  meldingen: [eigen(regelMetBeslistermijn, { wachtOp: 'toetser' }), { ...inBehandeling, resterendeDagen: 21 }],
};

/** Elke stand van R-004: jij met en zonder taak, de inwoner, de toetser en de besluitvormer, en een teruggestuurd besluit. */
export const werkvoorraadWachtOp: Werkvoorraad = {
  peildatum: '2026-11-23',
  meldingen: [
    { ...verstreken, resterendeDagen: -14 },
    eigen(regelMetBeslistermijn, { wachtOp: 'toetser' }),
    eigen(regelMetBeslistermijn, { id: 'M-11', zaaknummer: '2026-000011', wachtOp: 'besluitvormer' }),
    eigen(regelMetBeslistermijn, { id: 'M-12', zaaknummer: '2026-000012', taken: ['besluit teruggestuurd'] }),
    { ...inBehandeling, resterendeDagen: 21 },
    onderzoekUitgevoerd,
  ],
};

/** De gemeente wacht op een aanvulling van de aanvraag: de termijn staat stil en de inwoner is aan zet (R-090). */
export const werkvoorraadStaatStil: Werkvoorraad = {
  peildatum: '2026-11-23',
  meldingen: [eigen(regelStaatStil, { wachtOp: 'inwoner' })],
};
