import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import { centen } from '../inkomen/domain/centen.js';
import { leesRekeningnummer } from '../inkomen/domain/rekeningnummer.js';
import type { Administratie, Antwoord } from './administratie.js';

// Het nagebootste financiële systeem over HTTP (ADR-0049, optie 5A):
//   PUT /gemeenten/<gemeente>/opdrachten/<kenmerk>   een opdracht aanbieden
//   GET /gemeenten/<gemeente>/opdrachten/<kenmerk>   navragen
//   GET /gemeenten/<gemeente>/opdrachten?sinds=<tijdstip>   alles wat sindsdien is ontvangen; zonder `sinds` alles
//   GET /health
// De eerste twee geven `{ "standen": [{ "stand", "reden" }] }`, met alle standen tot nu toe. De vorm is die van deze PoC, niet van een bestaand pakket ([Q] F2).

const PAD = /^\/gemeenten\/([a-z][a-z0-9_]*)\/opdrachten\/([A-Za-z0-9-]{1,35})$/;
const LIJST = /^\/gemeenten\/([a-z][a-z0-9_]*)\/opdrachten$/;
const tijdstipSchema = z.iso.datetime({ offset: true }).nullable();
const HOOGSTENS_BYTES = 10_000;

const opdrachtSchema = z.strictObject({
  rekeningnummer: z.string().transform((waarde, ctx) => {
    const nummer = leesRekeningnummer(waarde);
    if (nummer !== null) return nummer;
    ctx.addIssue({ code: 'custom' });
    return z.NEVER;
  }),
  naam: z.string().min(1).max(200),
  bedrag: z.int().min(1).transform(centen),
});

/** `meld` krijgt een onverwachte fout; die kan gegevens bevatten. */
export function maakServer(administratie: Administratie, meld: (fout: unknown) => void): Server {
  return createServer((verzoek, antwoord) => {
    handelAf(administratie, verzoek, antwoord).catch((fout: unknown) => {
      meld(fout);
      if (antwoord.headersSent) antwoord.destroy();
      else stuur(antwoord, 500, {});
    });
  });
}

async function handelAf(administratie: Administratie, verzoek: IncomingMessage, antwoord: ServerResponse) {
  if (verzoek.method === 'GET' && verzoek.url === '/health') return stuur(antwoord, 200, {});
  const [pad = '', zoek] = (verzoek.url ?? '').split('?', 2);
  const [, vanGemeente] = LIJST.exec(pad) ?? [];
  if (vanGemeente !== undefined && verzoek.method === 'GET') {
    const sinds = tijdstipSchema.safeParse(new URLSearchParams(zoek).get('sinds'));
    if (!sinds.success) return stuur(antwoord, 400, {});
    return stuur(antwoord, 200, { opdrachten: await administratie.ontvangenSinds(vanGemeente, sinds.data) });
  }
  const [, gemeente, kenmerk] = PAD.exec(verzoek.url ?? '') ?? [];
  if (gemeente === undefined || kenmerk === undefined) return stuur(antwoord, 404, {});
  if (verzoek.method === 'GET') return geef(antwoord, await administratie.standen(gemeente, kenmerk));
  if (verzoek.method !== 'PUT') return stuur(antwoord, 405, {});
  const opdracht = opdrachtSchema.safeParse(await leesJson(verzoek));
  if (!opdracht.success) return stuur(antwoord, 400, {});
  return geef(antwoord, await administratie.ontvang(gemeente, { kenmerk, ...opdracht.data }));
}

/** Zonder antwoord valt de verbinding weg. */
function geef(antwoord: ServerResponse, standen: Antwoord): void {
  if (standen === undefined) antwoord.destroy();
  else stuur(antwoord, 200, { standen });
}

function stuur(antwoord: ServerResponse, status: number, inhoud: object): void {
  antwoord.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(inhoud));
}

/** Undefined als het geen JSON is of te groot is. */
async function leesJson(verzoek: IncomingMessage): Promise<unknown> {
  const delen: Buffer[] = [];
  let bytes = 0;
  for await (const deel of verzoek as AsyncIterable<Buffer>) {
    bytes += deel.length;
    if (bytes > HOOGSTENS_BYTES) return undefined;
    delen.push(deel);
  }
  try {
    return JSON.parse(Buffer.concat(delen).toString('utf8'));
  } catch {
    return undefined;
  }
}
