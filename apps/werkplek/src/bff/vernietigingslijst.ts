import { z } from 'zod';
import { metPeildatum } from '../adres';
import { CSRF, json, opnieuwNa } from './basis';
import { haal } from '../sessie';

// De vernietigingslijst van de teamleider (R-035, ADR-0041): de afgeronde zaken van de eigen teams die voorbij de
// vroegste dag van vernietigen zijn en niet zijn uitgezonderd (`GET /api/vernietigingslijst`). De API schrijft per
// getoonde zaak een auditregel `raadplegen` met het doel `bewaartermijn bewaken`.

/**
 * Eén regel van de lijst: de vaste velden van de API (`VERNIETIGINGSLIJST_VELDEN` in
 * `apps/api/src/archief/application/vernietigingslijst.ts`), zonder inhoud van de zaak.
 */
export const lijstregelSchema = z.object({
  zaak: z.string(),
  zaaknummer: z.string(),
  categorie: z.object({ nummer: z.string(), omschrijving: z.string() }),
  grondslag: z.string(),
  laatsteWijziging: z.string(),
  vroegsteDagVanVernietigen: z.string(),
  /** Tot en met wanneer de voorziening was toegekend; null als dat niet vastligt. */
  toegekendTot: z.string().nullable(),
  stand: z.enum(['wacht op controle', 'akkoord']),
});

export const vernietigingslijstSchema = z.object({
  peildatum: z.string(),
  zaken: z.array(lijstregelSchema),
});

export type Lijstregel = z.infer<typeof lijstregelSchema>;
export type Vernietigingslijst = z.infer<typeof vernietigingslijstSchema>;

export async function haalVernietigingslijst(peildatum?: string): Promise<Vernietigingslijst> {
  return json(await haal(metPeildatum('/api/vernietigingslijst', peildatum)), vernietigingslijstSchema);
}

/** Wat de API op een oordeel antwoordt: de status, bij een 409 of 422 de reden, bij een 503 na hoeveel seconden. */
export interface Oordeeluitkomst {
  status: number;
  reden: string | null;
  opnieuwNa: number | null;
}

async function uitkomstVan(antwoord: Response): Promise<Oordeeluitkomst> {
  const lichaam = z.object({ reden: z.string().optional() }).safeParse(await antwoord.json().catch(() => ({})));
  return {
    status: antwoord.status,
    reden: lichaam.success ? (lichaam.data.reden ?? null) : null,
    opnieuwNa: antwoord.status === 503 ? opnieuwNa(antwoord) : null,
  };
}

/** Akkoord op het vernietigen van een zaak op de lijst (`POST /api/vernietigingslijst/:zaak/akkoord`). */
export async function geefAkkoord(zaak: string): Promise<Oordeeluitkomst> {
  return uitkomstVan(
    await haal(`/api/vernietigingslijst/${encodeURIComponent(zaak)}/akkoord`, { method: 'POST', headers: CSRF }),
  );
}

/** Hoogstens zoveel tekens in de reden van een uitzondering; de API toetst het ook (R-035). */
export const REDEN_UITZONDERING_MAX = 500;

/**
 * Een zaak uitzonderen van vernietigen, met een reden en een einddatum in de toekomst
 * (`POST /api/vernietigingslijst/:zaak/uitzonderen`).
 */
export async function zonderUit(zaak: string, reden: string, einddatum: string): Promise<Oordeeluitkomst> {
  return uitkomstVan(
    await haal(`/api/vernietigingslijst/${encodeURIComponent(zaak)}/uitzonderen`, {
      method: 'POST',
      headers: { ...CSRF, 'content-type': 'application/json' },
      body: JSON.stringify({ reden, einddatum }),
    }),
  );
}
