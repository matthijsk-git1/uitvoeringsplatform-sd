import { z } from 'zod';
import { metPeildatum } from './adres';

// De werkplek praat alleen met de BFF op dezelfde origin (ADR-0018). Cookies gaan vanzelf
// mee; tokens ziet de werkplek nooit. Elk antwoord wordt gevalideerd: Zod op elke grens.

/** Verplicht bij elk wijzigend verzoek; de BFF weigert anders (CSRF). */
const CSRF = { 'X-Werkplek': '1' };

const ikSchema = z.object({ gemeente: z.string(), rollen: z.array(z.string()) });
const gemeentenSchema = z.array(z.object({ id: z.string(), naam: z.string() }));
const termijnstatusSchema = z.enum(['ruim', 'let op', 'vandaag', 'verstreken']);
const meldingSchema = z.object({
  id: z.string(),
  meldingsdatum: z.string(),
  status: z.enum(['nieuw', 'in behandeling', 'afgerond']),
  einddatum: z.string().nullable(),
  termijnstatus: termijnstatusSchema.nullable(),
  resterendeDagen: z.number().int().nullable(),
  uitleg: z.string(),
});
const werkvoorraadSchema = z.object({ peildatum: z.string(), meldingen: z.array(meldingSchema) });

export type Ik = z.infer<typeof ikSchema>;
export type Gemeente = z.infer<typeof gemeentenSchema>[number];
export type Melding = z.infer<typeof meldingSchema>;
export type Werkvoorraad = z.infer<typeof werkvoorraadSchema>;

export class BffFout extends Error {
  constructor(readonly status: number) {
    super(`BFF antwoordde ${status}`);
    this.name = 'BffFout';
  }
}

async function json<T>(antwoord: Response, schema: z.ZodType<T>): Promise<T> {
  if (!antwoord.ok) throw new BffFout(antwoord.status);
  return schema.parse(await antwoord.json());
}

/** Wie is ingelogd; undefined als er geen sessie is. */
export async function haalIk(): Promise<Ik | undefined> {
  const antwoord = await fetch('/auth/ik');
  if (antwoord.status === 401) return undefined;
  return json(antwoord, ikSchema);
}

export async function haalGemeenten(): Promise<Gemeente[]> {
  return json(await fetch('/auth/gemeenten'), gemeentenSchema);
}

export async function haalWerkvoorraad(peildatum?: string): Promise<Werkvoorraad> {
  return json(await fetch(metPeildatum('/api/werkvoorraad', peildatum)), werkvoorraadSchema);
}

/** Eén melding; undefined als die niet bestaat of niet aan jou is toegewezen (404, ADR-0015). */
export async function haalMelding(id: string, peildatum?: string): Promise<Melding | undefined> {
  const antwoord = await fetch(metPeildatum(`/api/meldingen/${encodeURIComponent(id)}`, peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, meldingSchema);
}

/** Geeft de HTTP-status terug; de aanroeper beslist wat 404 of 409 betekent. */
export async function pakOp(id: string): Promise<number> {
  const antwoord = await fetch(`/api/meldingen/${encodeURIComponent(id)}/oppakken`, { method: 'POST', headers: CSRF });
  return antwoord.status;
}

export async function logUit(): Promise<string> {
  const antwoord = await fetch('/auth/uitloggen', { method: 'POST', headers: CSRF });
  return (await json(antwoord, z.object({ uitlogUrl: z.string() }))).uitlogUrl;
}
