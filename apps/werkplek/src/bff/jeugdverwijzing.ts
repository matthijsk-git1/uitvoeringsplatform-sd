import { z } from 'zod';
import { haal } from '../sessie';
import { json } from './basis';
import { stuurHandeling } from './handeling';
import { jeugdaanvraagPad, jeugdzaakkopSchema, WOONPLAATS_GRONDEN, WOONPLAATS_UITKOMSTEN } from './jeugd';
import type { Jeugdhandeling } from './jeugdhandeling';
import {
  gezagsvaststellingSchema,
  toetsHoudtTegenSchema,
  toetsSchema,
  toetsvragenSchema,
  verwijzingSchema,
} from './verwijzing';

// Een zaak die met een verwijzing van een arts begon (R-110 tot en met R-114 van jeugd): de toets van de verwijzing, het gezag opvragen, en voor de
// teamleider de verzoeken waar geen zaak van kwam. De toelichtingen zijn vrije tekst over een kind: nooit in browseropslag of in een log.

/** De grens van de API (`apps/api/src/jeugd/domain/verwijzingstoets.ts`), hier alleen voor de uitleg. */
export const TOETSTOELICHTING_MAX = 2000;

/** Wat de inrichting van de gemeente over het gevraagde product zegt. */
export const PRODUCTSTANDEN = [
  'levert het gevraagde product',
  'levert een ander product',
  'levert deze hulp niet',
  'nog niet ingegaan',
  'gestopt',
] as const;
export type Productstand = (typeof PRODUCTSTANDEN)[number];

/** `VERWIJZINGSTOETS_VELDEN` in de API. */
export const jeugdverwijzingstoetsSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    /** 0 als er nog niets is opgeslagen. */
    versie: z.number().int().nonnegative(),
    opgeslagenOp: z.string().nullable(),
    toets: toetsSchema,
    woonplaats: z
      .object({ uitkomst: z.enum(WOONPLAATS_UITKOMSTEN), grond: z.enum(WOONPLAATS_GRONDEN) })
      .strict()
      .nullable(),
    onbeantwoord: toetsvragenSchema,
    houdtTegen: toetsHoudtTegenSchema,
    verwijzing: verwijzingSchema,
    /** Wat het systeem zelf weet: feiten, geen oordeel. */
    bekend: z
      .object({
        /** Op de dag van ontvangst. */
        leeftijd: z.number().int().nullable(),
        product: z.enum(PRODUCTSTANDEN),
        looptAl: z.boolean(),
      })
      .strict(),
  })
  .strict();
/** Alleen bij het ophalen: ook de kop van de zaak (R-041). */
export const verwijzingstoetsMetKopSchema = jeugdverwijzingstoetsSchema
  .extend({ zaakkop: jeugdzaakkopSchema })
  .strict();

export type Jeugdverwijzingstoets = z.infer<typeof jeugdverwijzingstoetsSchema>;
export type VerwijzingstoetsMetKop = z.infer<typeof verwijzingstoetsMetKopSchema>;

export interface Toetsinvoer {
  /** Beide leeg als de consulent deze vraag nog niet beantwoordde. */
  woonplaats: { uitkomst: string; grond: string };
  woonplaatsToelichting: string;
  verwijzing: boolean | null;
  verwijzingToelichting: string;
  contract: boolean | null;
  contractToelichting: string;
}

const pad = (aanvraag: string) => `${jeugdaanvraagPad(aanvraag)}/verwijzing`;

/** De laatste versie; undefined als de aanvraag niet bestaat, niet aan jou is toegewezen, of niet met een verwijzing begon (404). */
export async function haalVerwijzingstoets(aanvraag: string): Promise<VerwijzingstoetsMetKop | undefined> {
  const antwoord = await haal(pad(aanvraag));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, verwijzingstoetsMetKopSchema);
}

/** Slaat een nieuwe versie op; `versie` is de versie die het scherm toonde. Onvolledig mag. */
export const slaVerwijzingstoetsOp = (
  aanvraag: string,
  versie: number,
  invoer: Toetsinvoer,
): Promise<Jeugdhandeling<Jeugdverwijzingstoets>> =>
  stuurHandeling('PUT', pad(aanvraag), { versie, ...invoer }, jeugdverwijzingstoetsSchema);

export const jeugdgezagOpgevraagdSchema = z.object({ id: z.string(), uitkomst: gezagsvaststellingSchema }).strict();
export type JeugdgezagOpgevraagd = z.infer<typeof jeugdgezagOpgevraagdSchema>;

/** Vraagt de gezagsbron nu wie het gezag heeft (R-114). Zwijgt de bron, dan is dat ook een antwoord. */
export const vraagGezagOp = (aanvraag: string): Promise<Jeugdhandeling<JeugdgezagOpgevraagd>> =>
  stuurHandeling('POST', `${jeugdaanvraagPad(aanvraag)}/gezag`, undefined, jeugdgezagOpgevraagdSchema);

/** Waarom er uit een verzoek geen zaak kwam (R-110). */
export const REDENEN_ZONDER_ZAAK = ['kind onbekend', 'geen jeugdteam'] as const;
/** `VERZOEK_ZONDER_ZAAK_VELDEN` in de API: niets over het kind. */
export const jeugdverzoekenSchema = z.array(
  z
    .object({
      ontvangenOp: z.string(),
      aanbieder: z.string(),
      referentie: z.string(),
      reden: z.enum(REDENEN_ZONDER_ZAAK),
    })
    .strict(),
);
export type Jeugdverzoeken = z.infer<typeof jeugdverzoekenSchema>;

/** De verzoeken van de laatste acht weken waar geen zaak van kwam; een auditregel per bericht met het doel `jeugd werk verdelen`. */
export async function haalJeugdverzoeken(): Promise<Jeugdverzoeken> {
  return json(await haal('/api/jeugd/verzoeken-zonder-zaak'), jeugdverzoekenSchema);
}
