import { z } from 'zod';
import { metPeildatum } from '../adres';
import { CSRF, json } from './basis';
import { cliëntSchema } from './client';
import { taaksoortSchema, werkvoorraadregelSchema } from './werkvoorraad';
import { haal } from '../sessie';

// Eén melding, de zaak (W2): ophalen en oppakken.

/** Of het onderzoek is uitgevoerd (R-013): de eerste verstrekking van het verslag, de dag en of dat binnen de termijn was. */
const onderzoekSchema = z.object({
  uitgevoerdOp: z.string().nullable(),
  dag: z.string().nullable(),
  binnenTermijn: z.enum(['ja', 'nee']).nullable(),
});

/** De vorige consulent (R-010, AUD-067): alleen de naam, of null als de gemeente die niet kent. */
export const vorigeConsulentSchema = z.object({ naam: z.string().nullable() });
export type VorigeConsulent = z.infer<typeof vorigeConsulentSchema>;

/** Een taak bij de melding (ADR-0029): de eigenaar is afgeleid in de API, het scherm toont hem (nog) niet. */
const taakSchema = z.object({
  id: z.string(),
  soort: taaksoortSchema,
  correctieverzoek: z.string().nullable(),
  /** Bij een taak `retourbericht` (R-032): waarom ze ontstond, en bij een afkeur de retourcodes van de keten. */
  retourbericht: z
    .object({ aanleiding: z.enum(['afgekeurd', 'uitgebleven', 'niet verzonden']), retourcodes: z.array(z.string()) })
    .nullish(),
  status: z.enum(['open', 'afgehandeld']),
  eigenaar: z.string().nullable(),
});

/**
 * Eén melding (`GET /api/meldingen/:id`, `MeldingDetail` in de API): de regel van de werkvoorraad, met de
 * hulpvraag, de aanvraagdatum, document- en verslagmomenten, het onderzoek en de taken (R-011, R-013). Het schema van de regel zelf blijft in `./werkvoorraad.ts`.
 */
/** De categorie uit het selectiebesluit van de gemeente (R-034 van archief), zoals 8.1.1. */
export const bewaarcategorieSchema = z.object({ nummer: z.string(), omschrijving: z.string() });

/**
 * De bewaring van de zaak (R-034 van archief; ADR-0040): afgeleid door de API, het scherm rekent niets uit. Null
 * betekent "geen categorie": de zaak heeft dan geen vroegste dag van vernietigen.
 */
export const bewaringSchema = z.object({
  categorie: bewaarcategorieSchema,
  grondslag: z.string(),
  laatsteWijziging: z.string(),
  vroegsteDagVanVernietigen: z.string(),
});
export type Bewaring = z.infer<typeof bewaringSchema>;

export const meldingSchema = werkvoorraadregelSchema.extend({
  cliënt: cliëntSchema,
  hulpvraag: z.string().nullable(),
  /** Het einde van de onderzoekstermijn (R-001), ook als de beslistermijn loopt (R-027); null als het niet te bepalen is. */
  verslagmomenten: z.array(
    z.object({ dag: z.string(), soort: z.enum(['reactie', 'correctieverzoek', 'afhandeling']) }),
  ),
  documentmomenten: z.array(z.object({ dag: z.string(), soort: z.enum(['toegevoegd', 'vrijgegeven']) })),
  aanvraagdatum: z.string().nullable(),
  eindeOnderzoekstermijn: z.string().nullable(),
  onderzoek: onderzoekSchema,
  /** Van wie de melding kwam (R-010, AUD-067); null als er nog niemand was. */
  vorigeConsulent: vorigeConsulentSchema.nullable(),
  taken: z.array(taakSchema),
  /** Doorgestuurd of gesloten zonder besluit (R-091 en R-092 van wmo-aanvraag), of null. */
  einde: z.object({ soort: z.enum(['doorgestuurd', 'gesloten']), op: z.string() }).nullable(),
  /** Was het verslag op de dag van de aanvraag ouder dan een half jaar (R-092)? */
  verslagVerouderd: z.boolean(),
  bewaring: bewaringSchema.nullable(),
});

export type Melding = z.infer<typeof meldingSchema>;
export type Onderzoek = Melding['onderzoek'];
export type Taak = Melding['taken'][number];

/** Eén melding; undefined als die niet bestaat of niet aan jou is toegewezen (404, ADR-0015). */
export async function haalMelding(id: string, peildatum?: string): Promise<Melding | undefined> {
  const antwoord = await haal(metPeildatum(`/api/meldingen/${encodeURIComponent(id)}`, peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, meldingSchema);
}

/** Geeft de HTTP-status terug; de aanroeper beslist wat 404 of 409 betekent. */
export async function pakOp(id: string): Promise<number> {
  const antwoord = await haal(`/api/meldingen/${encodeURIComponent(id)}/oppakken`, { method: 'POST', headers: CSRF });
  return antwoord.status;
}
