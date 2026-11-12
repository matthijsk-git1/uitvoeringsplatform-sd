// Een grotere JSON-body op de routes die erom vragen, zonder de limiet elders op te hogen (ADR-0030). Overal
// geldt de standaard van NestJS (100 kB); een document toevoegen en een persoonlijk plan indienen (R-020)
// mogen tot 7 MB (5 MB in base64). Deze middleware leest de body van die routes zelf, met een grens, en zet
// `body`. De standaard parser van Express (body-parser 2) slaat daarna een verzoek over waarvan de stroom al
// gelezen is. Geen extra dependency. Een te grote body: 413; geen geldige JSON: 400. De API laat beide routes
// toe; alleen de twee BFF's bereiken haar (NetworkPolicy), en elke BFF laat er één toe, na sessie en CSRF.

export const GROTE_JSON_LIMIET = 7 * 1024 * 1024;

interface Verzoek {
  readonly method: string;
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

export function groteJsonOp(pad: RegExp, limiet = GROTE_JSON_LIMIET) {
  return (verzoek: Verzoek, antwoord: Antwoord, verder: (fout?: unknown) => void): void => {
    const soort = String(verzoek.headers['content-type'] ?? '').toLowerCase();
    if (verzoek.method !== 'POST' || !pad.test(verzoek.path) || !soort.startsWith('application/json')) {
      verder();
      return;
    }
    // Te groot: niets meer bewaren, de rest weglezen en pas aan het eind 413 antwoorden, zoals body-parser.
    // Wie meteen antwoordt en stopt met lezen, laat de afzender op een afgebroken verbinding (EPIPE) lopen
    // in plaats van op 413. In het cluster begrenst nginx de body al vóór de BFF.
    let teGroot = Number(verzoek.headers['content-length'] ?? 0) > limiet;
    const stukken: Buffer[] = [];
    let lengte = 0;
    let klaar = false;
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
    verzoek.on('error', (fout) => {
      if (klaar) return;
      klaar = true;
      verder(fout);
    });
    verzoek.resume();
    verzoek.on('end', () => {
      if (klaar) return;
      klaar = true;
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
    });
  };
}
