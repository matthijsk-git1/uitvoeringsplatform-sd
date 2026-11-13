// Een grotere JSON-body op de ene grote route van deze app, zonder de limiet elders op te hogen (ADR-0030,
// DOC4): een document toevoegen in de werkplek, een persoonlijk plan indienen in het portaal (R-020). Overal
// geldt de standaard van NestJS (100 kB); die route mag tot 7 MB (5 MB in base64). Deze middleware toetst
// eerst of het verzoek mag (sessie en CSRF), leest dan pas de body zelf, met een grens, en zet `body`. De
// standaard parser van Express (body-parser 2) slaat daarna een verzoek over waarvan de stroom al gelezen
// is. Geen extra dependency. Een te grote body: 413; geen geldige JSON: 400. Het lezen is gelijk aan
// apps/api/src/grote-json.ts; de API toetst geen sessie, want alleen de BFF's bereiken haar. In de werkplek
// gaan ook het verslag bijwerken en een correctie verwerken langs deze weg, tot 1 MB (VS4).

export const GROTE_JSON_LIMIET = 7 * 1024 * 1024;

/** Een vol concept van het verslag; de berekening staat bij dezelfde grens in apps/api/src/grote-json.ts (VS4). */
export const VERSLAG_JSON_LIMIET = 1024 * 1024;

interface Verzoek {
  readonly method: string;
  readonly url: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  body?: unknown;
  on(gebeurtenis: 'data', luisteraar: (stuk: Buffer) => void): unknown;
  on(gebeurtenis: 'end', luisteraar: () => void): unknown;
  on(gebeurtenis: 'error', luisteraar: (fout: Error) => void): unknown;
  resume(): unknown;
}
interface Antwoord {
  status(code: number): Antwoord;
  json(lichaam: unknown): unknown;
}

/**
 * Mag dit verzoek een grote body sturen? Een afwijzing gaat met `verder(fout)` naar de foutafhandeling van
 * NestJS, met dezelfde status als op elke andere route, zonder dat de body gelezen wordt.
 */
export type ToegangVoorDeBody = (verzoek: Verzoek) => Promise<void>;

export function groteJsonOp(pad: RegExp, toegang: ToegangVoorDeBody, limiet = GROTE_JSON_LIMIET, methode = 'POST') {
  return (verzoek: Verzoek, antwoord: Antwoord, verder: (fout?: unknown) => void): void => {
    const soort = String(verzoek.headers['content-type'] ?? '').toLowerCase();
    if (verzoek.method !== methode || !pad.test(verzoek.path) || !soort.startsWith('application/json')) {
      verder();
      return;
    }
    let klaar = false;
    const klaarMet = (stap: () => void): void => {
      if (klaar) return;
      klaar = true;
      stap();
    };
    // Vóór het wachten op de toegang: breekt de afzender af, dan is dat een fout en geen hangend verzoek.
    verzoek.on('error', (fout) => klaarMet(() => verder(fout)));

    const lees = (): void => {
      // Te groot: niets meer bewaren, de rest weglezen en pas aan het eind 413 antwoorden, zoals body-parser.
      // Wie meteen antwoordt en stopt met lezen, laat de afzender op een afgebroken verbinding (EPIPE) lopen
      // in plaats van op 413. In het cluster begrenst nginx de body al vóór de BFF.
      let teGroot = Number(verzoek.headers['content-length'] ?? 0) > limiet;
      const stukken: Buffer[] = [];
      let lengte = 0;
      verzoek.on('data', (stuk) => {
        if (teGroot) return;
        lengte += stuk.length;
        if (lengte > limiet) {
          teGroot = true;
          stukken.length = 0;
          return;
        }
        stukken.push(stuk);
      });
      verzoek.resume();
      verzoek.on('end', () =>
        klaarMet(() => {
          if (teGroot) {
            antwoord.status(413).json({ statusCode: 413, message: 'Verzoek te groot' });
            return;
          }
          try {
            verzoek.body = JSON.parse(Buffer.concat(stukken).toString('utf8'));
          } catch {
            antwoord.status(400).json({ statusCode: 400, message: 'Ongeldige JSON' });
            return;
          }
          verder();
        }),
      );
    };

    // Eerst sessie en CSRF, dan pas de body (DOC4). Wat er na een weigering nog binnenkomt, gooit Node weg
    // zonder het te bewaren.
    toegang(verzoek).then(
      () => {
        if (!klaar) lees();
      },
      (fout: unknown) => klaarMet(() => verder(fout)),
    );
  };
}
