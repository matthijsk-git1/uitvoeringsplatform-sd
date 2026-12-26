import { z } from 'zod';
import { CSRF, json, opnieuwNa } from './basis';
import { vorigeConsulentSchema } from './melding';
import { haal } from '../sessie';

// Mijn taken (W7): de open taken van de meldingen die aan jou zijn toegewezen (`GET /api/taken`, ADR-0029, aanvulling
// 2026-12-05). De API schrijft per getoonde melding een auditregel `raadplegen` met het doel `onderzoek`.

const mijnTaakSchema = z.object({
  id: z.string(),
  soort: z.enum([
    'mogelijke dubbele persoon',
    'overdracht',
    'correctieverzoek',
    'retourbericht',
    'besluit teruggestuurd',
    'besluit opnieuw aanbieden',
    'besluit versturen',
  ]),
  melding: z.string(),
  zaaknummer: z.string(),
  correctieverzoek: z.string().nullable(),
  /** Bij een taak `retourbericht` (R-032): waarom ze ontstond, en bij een afkeur de retourcodes van de keten. */
  retourbericht: z
    .object({ aanleiding: z.enum(['afgekeurd', 'uitgebleven', 'niet verzonden']), retourcodes: z.array(z.string()) })
    .nullish(),
  /** Bij een taak `overdracht` van wie de melding kwam (R-010, AUD-067); null als er nog niemand was. */
  vorigeConsulent: vorigeConsulentSchema.nullable(),
  /** Wanneer de taak ontstond (ISO). */
  sinds: z.string(),
});

export const mijnTakenSchema = z.object({ taken: z.array(mijnTaakSchema) });

export type MijnTaken = z.infer<typeof mijnTakenSchema>;
export type MijnTaak = MijnTaken['taken'][number];

export async function haalTaken(): Promise<MijnTaken> {
  return json(await haal('/api/taken'), mijnTakenSchema);
}

/**
 * Een taak `overdracht` afhandelen (besluit 6; `POST /api/meldingen/:id/taken/:taak/afhandelen`). Geeft de HTTP-status
 * terug en bij een 503 na hoeveel seconden opnieuw; de aanroeper beslist wat 404, 409 of 503 betekent.
 */
export async function handelOverdrachtAf(
  melding: string,
  taak: string,
): Promise<{ status: number; opnieuwNa: number | null }> {
  const antwoord = await haal(
    `/api/meldingen/${encodeURIComponent(melding)}/taken/${encodeURIComponent(taak)}/afhandelen`,
    { method: 'POST', headers: CSRF },
  );
  return { status: antwoord.status, opnieuwNa: antwoord.status === 503 ? opnieuwNa(antwoord) : null };
}

/**
 * De toewijzing opnieuw versturen vanuit een taak `retourbericht` (R-033;
 * `POST /api/meldingen/:id/taken/:taak/opnieuw-versturen`). Geeft de HTTP-status terug, bij een 409 of 422 de reden,
 * bij een 200 of er een nieuw bericht is gemaakt, en bij een 503 na hoeveel seconden opnieuw.
 */
export async function verstuurOpnieuw(
  melding: string,
  taak: string,
): Promise<{ status: number; reden: string | null; opnieuwVerstuurd: boolean | null; opnieuwNa: number | null }> {
  const antwoord = await haal(
    `/api/meldingen/${encodeURIComponent(melding)}/taken/${encodeURIComponent(taak)}/opnieuw-versturen`,
    { method: 'POST', headers: CSRF },
  );
  const lichaam = z
    .object({ reden: z.string().optional(), opnieuwVerstuurd: z.boolean().optional() })
    .safeParse(await antwoord.json().catch(() => ({})));
  return {
    status: antwoord.status,
    reden: lichaam.success ? (lichaam.data.reden ?? null) : null,
    opnieuwVerstuurd: lichaam.success ? (lichaam.data.opnieuwVerstuurd ?? null) : null,
    opnieuwNa: antwoord.status === 503 ? opnieuwNa(antwoord) : null,
  };
}

/** Hoogstens zoveel tekens in de reden; de API toetst het ook (R-033). */
export const REDEN_NIET_OPNIEUW_VERSTUREN_MAX = 500;

/**
 * Een taak `retourbericht` afhandelen zonder opnieuw te versturen, met een reden (R-033; ADR-0038, aanvulling
 * 2026-12-20; `POST /api/meldingen/:id/taken/:taak/niet-opnieuw-versturen`). Geeft de HTTP-status terug, bij een 409
 * of 422 de reden van de API, en bij een 503 na hoeveel seconden opnieuw.
 */
export async function handelAfZonderVersturen(
  melding: string,
  taak: string,
  reden: string,
): Promise<{ status: number; reden: string | null; opnieuwNa: number | null }> {
  const antwoord = await haal(
    `/api/meldingen/${encodeURIComponent(melding)}/taken/${encodeURIComponent(taak)}/niet-opnieuw-versturen`,
    { method: 'POST', headers: { ...CSRF, 'content-type': 'application/json' }, body: JSON.stringify({ reden }) },
  );
  const lichaam = z.object({ reden: z.string().optional() }).safeParse(await antwoord.json().catch(() => ({})));
  return {
    status: antwoord.status,
    reden: lichaam.success ? (lichaam.data.reden ?? null) : null,
    opnieuwNa: antwoord.status === 503 ? opnieuwNa(antwoord) : null,
  };
}
