import { type Afgerond, afgerondSchema } from '../bff/werkvoorraad';

// Voorbeelden van de lijst Afgerond (`GET /api/werkvoorraad/afgerond`, R-004): de eigen meldingen die de afgelopen zes weken zijn afgerond.
// Alleen synthetisch, met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = afgerondSchema;

const peildatum = '2026-11-16';

/** Met een besluit, ingetrokken, doorgestuurd en gesloten; het laatst afgerond bovenaan. */
export const afgerond: Afgerond = {
  peildatum,
  zaken: [
    {
      id: 'M-22',
      zaaknummer: '2026-000022',
      meldingsdatum: '2026-09-14',
      afgerondOp: '2026-11-12',
      wijze: 'besluit bekendgemaakt',
    },
    {
      id: 'M-21',
      zaaknummer: '2026-000021',
      meldingsdatum: '2026-09-07',
      afgerondOp: '2026-10-29',
      wijze: 'aanvraag ingetrokken',
    },
    {
      id: 'M-20',
      zaaknummer: '2026-000020',
      meldingsdatum: '2026-10-19',
      afgerondOp: '2026-10-22',
      wijze: 'doorgestuurd',
    },
    {
      id: 'M-19',
      zaaknummer: '2026-000019',
      meldingsdatum: '2026-07-06',
      afgerondOp: '2026-10-08',
      wijze: 'zaak gesloten',
    },
  ],
};

/** Achttien afgeronde meldingen: een pagina vol en een tweede. */
export const veelAfgerond: Afgerond = {
  peildatum,
  zaken: Array.from({ length: 18 }, (_, i) => ({
    id: `M-${201 + i}`,
    zaaknummer: `2026-000${201 + i}`,
    meldingsdatum: '2026-09-01',
    afgerondOp: `2026-10-${31 - i}`,
    wijze: 'besluit bekendgemaakt' as const,
  })),
};

/** De afgelopen zes weken is er niets afgerond. */
export const nietsAfgerond: Afgerond = { peildatum, zaken: [] };
