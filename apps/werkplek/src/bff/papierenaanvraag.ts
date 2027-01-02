import { z } from 'zod';
import { haal } from '../sessie';
import { BffFout, json, redenVan422 } from './basis';
import { alsBase64 } from './documentinhoud';
import { type Handeling, stuurHandeling } from './handeling';
import { centenSchema, type LEEFVORMEN } from './inkomen';

// Een aanvraag voor bijzondere bijstand op papier aannemen (R-097 van inkomen). De schema's volgen precies de vaste velden van de API
// (`GEVONDEN_AANVRAGER_VELDEN` in apps/api/src/inkomen/application/papieren-aanvraag-aannemen.ts). Het BSN gaat alleen in de body van een verzoek.

// De vaste waarden zijn die van de API; `inkomen.test.ts` legt ze ernaast (ADR-0028).
export const PAPIERWEGEN = ['post', 'balie'] as const;
export type Papierweg = (typeof PAPIERWEGEN)[number];
/** De grens van de API, hier alleen voor de uitleg; de API toetst. */
export const MAX_KANTOOR = 200;

/** Wie het doet, moet ook in een team van Inkomen zitten; anders weigert de API (403). Een eigen reden, geen van de API. */
export const GEEN_TEAM = 'niet in een team van Inkomen';

const PAD = '/api/inkomen/papieren-aanvragen';

export const aanvragerSchema = z.object({ naam: z.string(), geboortedatum: z.string(), adres: z.string() }).strict();
export const papierformulierSchema = z
  .object({
    inkomensmaand: z.string(),
    vermogensgrens: centenSchema,
    /** De grens voor de inwoner en een partner samen (R-099); null als die niet bekend is. */
    vermogensgrensMetPartner: centenSchema.nullable(),
  })
  .strict();
const aangenomenSchema = z.object({ id: z.string(), zaaknummer: z.string() }).strict();

export type Aanvrager = z.infer<typeof aanvragerSchema>;
export type Papierformulier = z.infer<typeof papierformulierSchema>;
export type Aangenomen = z.infer<typeof aangenomenSchema>;

/** Wat de brief zegt; null waar ze niets zegt. */
export interface Papierenaanvraag {
  bsn: string;
  weg: Papierweg;
  ontvangenOp: string;
  leefvorm: (typeof LEEFVORMEN)[number] | null;
  maandinkomen: number | null;
  vermogen: { getoondeGrens: number; bedrag: number | null } | null;
  rekeningnummer: string | null;
  kantoor: { naam: string; wilBetaling: boolean } | null;
  scan: Uint8Array;
  /** Dezelfde bij elke poging: zo ontstaat er geen tweede aanvraag (ADR-0046). */
  inzending: string;
}

/** De maand van het inkomen en de vermogensgrens bij een dag van ontvangst, of de reden waarom het met die dag niet kan (422). */
export async function haalPapierformulier(dag: string): Promise<Papierformulier | { reden: string }> {
  const antwoord = await haal(`${PAD}/formulier/${encodeURIComponent(dag)}`);
  return antwoord.status === 422 ? { reden: await redenVan422(antwoord) } : json(antwoord, papierformulierSchema);
}

async function metTeam<T>(werk: Promise<Handeling<T>>): Promise<Handeling<T>> {
  try {
    return await werk;
  } catch (fout) {
    if (fout instanceof BffFout && fout.status === 403) return { soort: 'ongeldig', reden: GEEN_TEAM, ontbreekt: [] };
    throw fout;
  }
}

/** Wie er bij dit BSN hoort. Elke keer een auditregel; er ontstaat niets. */
export const zoekAanvragerOp = (bsn: string): Promise<Handeling<Aanvrager>> =>
  metTeam(stuurHandeling('POST', '/api/inkomen/aanvragers/opzoeken', { bsn }, aanvragerSchema));

export const neemPapierenAanvraagAan = ({ scan, ...brief }: Papierenaanvraag): Promise<Handeling<Aangenomen>> =>
  metTeam(stuurHandeling('POST', PAD, { ...brief, scan: alsBase64(scan) }, aangenomenSchema));
