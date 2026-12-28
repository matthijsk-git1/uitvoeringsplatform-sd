import { z } from 'zod';
import { json } from './basis';
import { jeugdaanvraagPad, jeugdzaakkopSchema } from './jeugd';
import { stuurHandeling } from './handeling';
import type { Jeugdhandeling } from './jeugdhandeling';
import { haal } from '../sessie';

// De beoordeling van een aanvraag voor jeugdhulp (R-042 van jeugd; `GET` en `PUT /api/jeugd/aanvragen/:id/beoordeling`).
// Vrije tekst over een kind: nooit in browseropslag of in een log.

/** De delen die de consulent invult, in de volgorde van het scherm. */
export const BEOORDELINGSDELEN = [
  'hulpvraag',
  'problemen',
  'nodigeHulp',
  'eigenMogelijkheden',
  'andereWet',
  'betrokkenheidKind',
  'verantwoordelijke',
] as const;
export type Beoordelingsdeel = (typeof BEOORDELINGSDELEN)[number];
export type Beoordelingsdelen = Record<Beoordelingsdeel, string>;

/** De grenzen van de API (`apps/api/src/jeugd/domain/beoordeling.ts`), hier alleen voor de uitleg; de API toetst. */
export const MAX_ONDERDEEL = 4000;
export const MAX_VERANTWOORDELIJKE = 100;

const delen = {
  hulpvraag: z.string(),
  problemen: z.string(),
  nodigeHulp: z.string(),
  eigenMogelijkheden: z.string(),
  andereWet: z.string(),
  betrokkenheidKind: z.string(),
  verantwoordelijke: z.string(),
};
/** Alleen de inhoud, zoals de jeugdbesluitvormer haar leest (R-043). */
export const beoordelingsdelenSchema = z.object(delen).strict();

export const jeugdbeoordelingSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** 0 als er nog niets is opgeslagen. */
    versie: z.number().int().nonnegative(),
    opgeslagenOp: z.string().nullable(),
    ...delen,
    ontbreekt: z.array(z.string()),
  })
  .strict();

/** Alleen bij het ophalen: ook de kop van de zaak (R-041). */
export const beoordelingMetKopSchema = jeugdbeoordelingSchema.extend({ zaakkop: jeugdzaakkopSchema }).strict();
export type BeoordelingMetKop = z.infer<typeof beoordelingMetKopSchema>;

export type Jeugdbeoordeling = z.infer<typeof jeugdbeoordelingSchema>;

const pad = (aanvraag: string) => `${jeugdaanvraagPad(aanvraag)}/beoordeling`;

/** De laatste versie; undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBeoordeling(aanvraag: string): Promise<BeoordelingMetKop | undefined> {
  const antwoord = await haal(pad(aanvraag));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, beoordelingMetKopSchema);
}

/** Slaat een nieuwe versie op; `versie` is de versie die het scherm toonde. Onvolledig mag. */
export const slaBeoordelingOp = (
  aanvraag: string,
  versie: number,
  delen: Beoordelingsdelen,
): Promise<Jeugdhandeling<Jeugdbeoordeling>> =>
  stuurHandeling('PUT', pad(aanvraag), { versie, ...delen }, jeugdbeoordelingSchema);
