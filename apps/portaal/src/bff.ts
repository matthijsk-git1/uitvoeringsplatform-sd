import { z } from 'zod';

// Het portaal praat alleen met de eigen BFF op dezelfde origin (ADR-0018, ADR-0026). Cookies gaan
// vanzelf mee; tokens en het BSN ziet het portaal nooit. Elk antwoord wordt gevalideerd: Zod op elke grens.

/** Verplicht bij elk wijzigend verzoek; de BFF weigert anders (CSRF, ADR-0026: dezelfde header). */
const CSRF = { 'X-Werkplek': '1' };

const ikSchema = z.object({ gemeente: z.string(), rollen: z.array(z.string()) });
const gemeentenSchema = z.array(z.object({ id: z.string(), naam: z.string() }));
const termijnSchema = z.object({ einddatum: z.string(), uitleg: z.string() });
const eigenGegevensSchema = z.object({
  voornamen: z.string(),
  achternaam: z.string(),
  geboortedatum: z.string(),
  adres: z.object({ straat: z.string(), huisnummer: z.string(), postcode: z.string(), woonplaats: z.string() }),
  herkomst: z.literal('brp'),
});
const ingediendSchema = z.object({
  id: z.string(),
  meldingsdatum: z.string(),
  bevestiging: z.object({
    onderzoek: termijnSchema,
    persoonlijkPlan: z.object({ dagenNaMelding: z.number().int(), uitleg: z.string() }),
    cliëntondersteuning: z.object({ uitleg: z.string() }),
  }),
});
const eigenMeldingSchema = z.object({
  id: z.string(),
  meldingsdatum: z.string(),
  status: z.string(),
  onderzoekstermijn: termijnSchema,
});
const eigenZaakSchema = eigenMeldingSchema.extend({
  hulpvraag: z.string().nullable(),
  verslagen: z.array(z.string()),
});

export type Ik = z.infer<typeof ikSchema>;
export type Gemeente = z.infer<typeof gemeentenSchema>[number];
export type EigenGegevens = z.infer<typeof eigenGegevensSchema>;
export type Ingediend = z.infer<typeof ingediendSchema>;
export type EigenMelding = z.infer<typeof eigenMeldingSchema>;
export type EigenZaak = z.infer<typeof eigenZaakSchema>;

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

/** De eigen gegevens uit de BRP; undefined als de BRP ze niet kent (404). */
export async function haalEigenGegevens(): Promise<EigenGegevens | undefined> {
  const antwoord = await fetch('/api/portaal/mijn-gegevens');
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenGegevensSchema);
}

/** Een melding voor zichzelf (keuze 2 van het plan: namens een ander nog niet in de schermen). */
export async function meld(hulpvraag: string): Promise<Ingediend> {
  const antwoord = await fetch('/api/portaal/meldingen', {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ hulpvraag, melding: { voor: 'zichzelf' } }),
  });
  return json(antwoord, ingediendSchema);
}

export async function haalEigenMeldingen(): Promise<EigenMelding[]> {
  return json(await fetch('/api/portaal/meldingen'), z.array(eigenMeldingSchema));
}

/** Eén eigen melding; undefined als die niet bestaat of niet van jou is (404). */
export async function haalEigenZaak(id: string): Promise<EigenZaak | undefined> {
  const antwoord = await fetch(`/api/portaal/meldingen/${encodeURIComponent(id)}`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenZaakSchema);
}

export async function logUit(): Promise<string> {
  const antwoord = await fetch('/auth/uitloggen', { method: 'POST', headers: CSRF });
  return (await json(antwoord, z.object({ uitlogUrl: z.string() }))).uitlogUrl;
}
