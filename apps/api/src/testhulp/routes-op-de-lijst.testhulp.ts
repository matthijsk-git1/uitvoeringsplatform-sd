// Routes zonder unittest over HTTP. Een nieuwe route komt hier niet op: geef hem een test (testhulp/api.testhulp.ts helpt).

const werkvoorraad = 'wmo-melding/werkvoorraad.integratie.test.ts';
const verstrekken = 'wmo-melding/verstrekken.integratie.test.ts';
const correctie = 'wmo-melding/correctie.integratie.test.ts';
const documenten = 'wmo-melding/documenten.integratie.test.ts';

/** Over HTTP getest tegen de echte database en Keycloak (`pnpm --filter @uitvoeringsplatform/api test:integratie`), met welk bestand. */
export const INTEGRATIETEST: Readonly<Record<string, string>> = {
  'GET /werkvoorraad': werkvoorraad,
  'GET /meldingen/:id': werkvoorraad,
  'POST /meldingen/:id/oppakken': werkvoorraad,
  'GET /teamwerkvoorraad': 'wmo-melding/teamwerkvoorraad.integratie.test.ts',
  'GET /meldingen/:id/verslag': 'wmo-melding/verslag.integratie.test.ts',
  'PUT /meldingen/:id/verslag': 'wmo-melding/verslag.integratie.test.ts',
  'POST /meldingen/:id/verslag/verstrekken': verstrekken,
  'POST /meldingen/:id/verslag/correcties/:correctie/verwerken': correctie,
  'POST /meldingen/:id/verslag/correcties/:correctie/niet-overnemen': correctie,
  'GET /meldingen/:id/verslag/versies/:versie/verschillen': correctie,
  'POST /meldingen/:id/documenten': documenten,
  'GET /meldingen/:id/documenten': documenten,
  'GET /meldingen/:id/documenten/:document': documenten,
  'POST /meldingen/:id/documenten/:document/vrijgeven': documenten,
};
