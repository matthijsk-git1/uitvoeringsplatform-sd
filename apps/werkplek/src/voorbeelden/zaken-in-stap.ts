import { zakenInStapSchema, type ZakenInStap } from '../bff/stappen';

// Voorbeelden van de zaken in één stap (`GET /api/teams/:team/stappen/:stap`, R-083; bij Jeugd en bijzondere bijstand onder
// `/api/jeugd` en `/api/inkomen`). Alleen synthetisch, met vaste datums. Elke andere export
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

/** Jeugd: twee aanvragen waarvan het besluit wordt voorbereid; van de tweede is de einddatum niet te berekenen (R-038 van jeugd). */
export const bijJeugdInVoorbereiding: ZakenInStap = {
  peildatum: '2027-03-16',
  team: { id: 'jeugd', naam: 'Team Jeugd' },
  stap: 'voorbereiden',
  zaken: [
    {
      zaaknummer: '2027-000042',
      dagen: 26,
      termijn: 'beslistermijn',
      einddatum: '2027-03-30',
      termijnstatus: 'let op',
      resterendeDagen: 14,
    },
    {
      zaaknummer: '2027-000043',
      dagen: 4,
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
    },
  ],
};

/** Bijzondere bijstand: de inwoner levert stukken aan, dus de termijn staat stil (R-063 van inkomen). */
export const wachtOpStukken: ZakenInStap = {
  peildatum: '2027-02-22',
  team: { id: 'inkomen', naam: 'Team Inkomen' },
  stap: 'stukken',
  zaken: [
    {
      zaaknummer: '2027-000012',
      dagen: 17,
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: null,
      resterendeDagen: null,
    },
  ],
};

/** Bij de Wmo: één zaak staat stil, en bij één was de termijn al voorbij toen de gemeente om stukken vroeg (R-090 van wmo-aanvraag). */
export const wmoWachtOpStukken: ZakenInStap = {
  peildatum: '2026-11-23',
  team,
  stap: 'stukken',
  zaken: [
    {
      zaaknummer: '2026-000002',
      dagen: 6,
      termijn: 'beslistermijn',
      einddatum: '2026-11-16',
      termijnstatus: 'verstreken',
      resterendeDagen: -7,
    },
    {
      zaaknummer: '2026-000006',
      dagen: 4,
      termijn: 'beslistermijn',
      einddatum: null,
      termijnstatus: 'staat stil',
      resterendeDagen: null,
    },
  ],
};
