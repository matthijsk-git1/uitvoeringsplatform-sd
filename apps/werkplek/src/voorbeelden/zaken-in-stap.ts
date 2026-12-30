import { zakenInStapSchema, type ZakenInStap } from '../bff/stappen';

// Voorbeelden van de zaken in één stap (`GET /api/teams/:team/stappen/:stap`, R-083). Alleen synthetisch, met vaste datums. Elke andere export
// dan `schema` is een voorbeeld.

export const schema = zakenInStapSchema;

const peildatum = '2026-11-16';
const team = { id: 'noord', naam: 'Team Noord' };

/** Drie zaken in onderzoek, de langst wachtende bovenaan. */
export const inOnderzoek: ZakenInStap = {
  peildatum,
  team,
  stap: 'onderzoek',
  zaken: [
    {
      zaaknummer: '2026-000003',
      dagen: 38,
      termijn: 'onderzoekstermijn',
      einddatum: '2026-11-13',
      termijnstatus: 'verstreken',
      resterendeDagen: -3,
    },
    {
      zaaknummer: '2026-000002',
      dagen: 12,
      termijn: 'onderzoekstermijn',
      einddatum: '2026-11-23',
      termijnstatus: 'let op',
      resterendeDagen: 7,
    },
    {
      zaaknummer: '2026-000001',
      dagen: 1,
      termijn: 'onderzoekstermijn',
      einddatum: '2026-12-14',
      termijnstatus: 'ruim',
      resterendeDagen: 28,
    },
  ],
};

/** Een afgeronde zaak die op de aanbieder wacht: er loopt geen termijn. */
export const bijDeAanbieder: ZakenInStap = {
  peildatum,
  team,
  stap: 'antwoord',
  zaken: [
    { zaaknummer: '2026-000008', dagen: 5, termijn: null, einddatum: null, termijnstatus: null, resterendeDagen: null },
  ],
};

/** Achttien zaken die op de inwoner wachten: een pagina vol en een tweede. */
export const veelBijDeInwoner: ZakenInStap = {
  peildatum,
  team,
  stap: 'aanvraag',
  zaken: Array.from({ length: 18 }, (_, i) => ({
    zaaknummer: `2026-000${101 + i}`,
    dagen: 52 - i,
    termijn: 'onderzoekstermijn' as const,
    einddatum: '2026-11-02',
    termijnstatus: 'onderzoek uitgevoerd' as const,
    resterendeDagen: null,
  })),
};

/** Sinds de teamleider de aantallen zag, is de laatste zaak verder gegaan. */
export const niemandWacht: ZakenInStap = { peildatum, team, stap: 'toetsen', zaken: [] };
