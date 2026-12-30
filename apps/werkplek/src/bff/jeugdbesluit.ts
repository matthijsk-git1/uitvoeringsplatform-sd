import { z } from 'zod';
import { json } from './basis';
import {
  aanvragerSchema,
  andereOuderSchema,
  beslissingSchema,
  besluitstandSchema,
  gezagSchema,
  jeugdaanvraagPad,
  jeugdzaakkopSchema,
  kindSchema,
  woonplaatsSchema,
} from './jeugd';
import { beoordelingsdelenSchema } from './jeugdbeoordeling';
import { stuurHandeling } from './handeling';
import type { Jeugdhandeling } from './jeugdhandeling';
import { haal } from '../sessie';

// Het besluit bij een aanvraag voor jeugdhulp (R-043 van jeugd): de jeugdconsulent bereidt het voor en biedt het aan
// (`/api/jeugd/aanvragen/:id/besluit`), de jeugdbesluitvormer stelt het vast en maakt het bekend (`/api/jeugd/besluiten`).
// De motivering is vrije tekst over een kind: nooit in browseropslag of in een log. De stand, wat ontbreekt en wat er in de
// weg staat, komen uit de API.

/** De lijsten van iJw 3.2 (`apps/api/src/berichtenverkeer/domain/toewijzingsbericht.ts`); een andere waarde weigert de API (422). */
export const EENHEDEN = ['minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'] as const;
export const FREQUENTIES = ['per dag', 'per week', 'per maand', 'totaal'] as const;
/** De grens van de API, hier alleen voor de uitleg. */
export const MOTIVERING_MAX = 10_000;
export const REDEN_MAX = 500;

const inhoud = {
  aanbieder: z.string().nullable(),
  motivering: z.string().nullable(),
  ingangsdatum: z.string().nullable(),
  einddatum: z.string().nullable(),
  omvang: z
    .object({
      volume: z.number().nullable(),
      eenheid: z.enum(EENHEDEN).nullable(),
      frequentie: z.enum(FREQUENTIES).nullable(),
    })
    .strict(),
  /** Niet null: na het besluit gaat er geen bericht naar de aanbieder (R-044). */
  redenNietViaBerichtenverkeer: z.string().nullable(),
};

/** Wat het systeem invult; niemand verandert het in de werkplek. */
const vastSchema = z
  .object({
    wettelijkVoorschrift: z.string(),
    rechtsmiddelen: z.string(),
    /** Null als de gemeente het nog niet heeft ingesteld; vaststellen kan dan niet. */
    namens: z.string().nullable(),
    mandaatbesluit: z.string().nullable(),
  })
  .strict();

/** Het besluit zoals het is vastgesteld: een momentopname. */
const vastgesteldBesluitSchema = z
  .object({
    sjabloonversie: z.string(),
    dagtekening: z.string(),
    aanvraagdatum: z.string(),
    voorziening: z.string(),
    kind: z.string(),
    aanbieder: z.string(),
    besluit: z.string(),
    ingangsdatum: z.string(),
    einddatum: z.string(),
    omvang: z.object({ volume: z.number(), eenheid: z.string(), frequentie: z.string() }).strict(),
    motivering: z.string(),
    wettelijkVoorschrift: z.string(),
    rechtsmiddelen: z.string(),
    namens: z.string(),
    mandaatbesluit: z.string(),
  })
  .strict();

/** De laatste dag voor bezwaar is er pas als het besluit is bekendgemaakt. */
const bekendgemaaktBesluitSchema = vastgesteldBesluitSchema.extend({ bezwaarTot: z.string() }).strict();

/** De brief met een vastgesteld besluit (`BRIEF_VELDEN` in de API): zonder adres, en nog zonder laatste dag voor bezwaar. */
export const besluitbriefSchema = vastgesteldBesluitSchema.extend({ zaaknummer: z.string(), aan: z.string() }).strict();

/** `BESLUIT_VOORBEREIDEN_VELDEN` in de API. */
export const jeugdbesluitVoorbereidenSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    datumVanOntvangst: z.string(),
    stand: besluitstandSchema,
    /** Het concept was aangeboden, maar daarna wijzigde de gemeente wie er ondertekent: opnieuw aanbieden (R-043). */
    inrichtingVeranderd: z.boolean(),
    /** Het concept was aangeboden, maar daarna wijzigde de gemeente de productcode van deze aanbieder (R-043). */
    aanbodVeranderd: z.boolean(),
    /** Het concept was aangeboden, maar de ingangsdatum ligt na de laatste dag van de aanbieder of het product (R-043). */
    productBeeindigd: z.boolean(),
    /** Waarom de besluitvormer het terugstuurde, en wanneer; null als dat niet gebeurde of er opnieuw is aangeboden (R-043). */
    teruggestuurd: z.object({ reden: z.string(), tijdstip: z.string() }).strict().nullable(),
    /** 0 als er nog niets is opgeslagen. */
    versie: z.number().int().nonnegative(),
    opgeslagenOp: z.string().nullable(),
    /** Met de laatste dag waarop hulp van deze aanbieder nog kan ingaan, of null. */
    aanbieders: z.array(
      z
        .object({
          id: z.string(),
          naam: z.string(),
          laatsteDag: z.string().nullable(),
          /** Niet null: het product van deze aanbieder gaat pas op deze dag in. */
          eersteDag: z.string().nullable(),
        })
        .strict(),
    ),
    ...inhoud,
    /** Alleen voor het bericht aan de aanbieder; de besluitvormer ziet het niet. */
    telefoonOuder: z.string().nullable(),
    vast: vastSchema,
    ontbreekt: z.array(z.string()),
    beoordelingOntbreekt: z.array(z.string()),
    woonplaatsHoudtTegen: woonplaatsSchema.shape.houdtTegen,
    besluit: bekendgemaaktBesluitSchema.nullable(),
    /** De dag waarop het besluit op de post ging; null als het via het portaal ging of nog niet is verstuurd. */
    verzondenOp: z.string().nullable(),
  })
  .strict();
/** Alleen bij het ophalen: ook de kop van de zaak (R-041 van jeugd). */
export const besluitMetKopSchema = jeugdbesluitVoorbereidenSchema.extend({ zaakkop: jeugdzaakkopSchema }).strict();
export type BesluitMetKop = z.infer<typeof besluitMetKopSchema>;

const regelSchema = z
  .object({
    id: z.string(),
    zaaknummer: z.string(),
    voorziening: z.string(),
    datumVanOntvangst: z.string(),
    beslissing: beslissingSchema,
  })
  .strict();
export const jeugdbesluitenSchema = z.array(regelSchema);

/** `JEUGDBESLUIT_TER_VASTSTELLING_VELDEN` in de API; de aanbieder is hier een naam. */
export const jeugdbesluitTerVaststellingSchema = regelSchema
  .extend({
    versie: z.number().int(),
    beoordelingsversie: z.number().int(),
    concept: z.object({ ...inhoud, aanbieder: z.string() }).strict(),
    vast: vastSchema,
    beoordeling: beoordelingsdelenSchema,
    kind: kindSchema,
    aanvrager: aanvragerSchema,
    gezag: gezagSchema,
    andereOuder: andereOuderSchema,
    woonplaats: woonplaatsSchema,
    /** Per post maakt vaststellen het besluit nog niet bekend. */
    kanaal: z.enum(['portaal', 'post']),
    /** Waarom vaststellen nu niet kan; een vaste reden, of null. Het gezag van dit moment staat er niet in. */
    houdtTegen: z.string().nullable(),
  })
  .strict();

export const jeugdbesluitVastgesteldSchema = z
  /** `bezwaarTot` is null als het besluit nog per post moet worden verstuurd. */
  .object({ id: z.string(), dagtekening: z.string(), bezwaarTot: z.string().nullable() })
  .strict();

export const jeugdbesluitTeruggestuurdSchema = z.object({ id: z.string() }).strict();

export const jeugdbesluitVerzondenSchema = z
  .object({ id: z.string(), verzondenOp: z.string(), bezwaarTot: z.string() })
  .strict();

export type JeugdbesluitVoorbereiden = z.infer<typeof jeugdbesluitVoorbereidenSchema>;
export type Jeugdbesluiten = z.infer<typeof jeugdbesluitenSchema>;
export type JeugdbesluitTerVaststelling = z.infer<typeof jeugdbesluitTerVaststellingSchema>;
export type JeugdbesluitVastgesteld = z.infer<typeof jeugdbesluitVastgesteldSchema>;
export type JeugdbesluitTeruggestuurd = z.infer<typeof jeugdbesluitTeruggestuurdSchema>;
export type JeugdbesluitVerzonden = z.infer<typeof jeugdbesluitVerzondenSchema>;
export type Besluitbrief = z.infer<typeof besluitbriefSchema>;
export type BekendgemaaktBesluit = z.infer<typeof bekendgemaaktBesluitSchema>;
export type VasteTekst = z.infer<typeof vastSchema>;

/** Wat de consulent invult; leeg mag. */
export interface Besluitinvoer {
  aanbieder: string;
  motivering: string;
  ingangsdatum: string;
  einddatum: string;
  omvang: { volume: number | null; eenheid: string; frequentie: string };
  telefoonOuder: string;
  /** Leeg: de toewijzing gaat als bericht naar de aanbieder. */
  redenNietViaBerichtenverkeer: string;
}

const pad = (aanvraag: string) => `${jeugdaanvraagPad(aanvraag)}/besluit`;
const terVaststelling = (aanvraag: string) => `/api/jeugd/besluiten/${encodeURIComponent(aanvraag)}`;

/** De laatste versie; undefined als de aanvraag niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBesluitVoorbereiden(aanvraag: string): Promise<BesluitMetKop | undefined> {
  const antwoord = await haal(pad(aanvraag));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, besluitMetKopSchema);
}

/** Slaat een nieuwe versie op; `versie` is de versie die het scherm toonde. */
export const slaBesluitOp = (
  aanvraag: string,
  versie: number,
  invoer: Besluitinvoer,
): Promise<Jeugdhandeling<JeugdbesluitVoorbereiden>> =>
  stuurHandeling(
    'PUT',
    pad(aanvraag),
    { versie, ...invoer, nietViaBerichtenverkeer: invoer.redenNietViaBerichtenverkeer.trim() !== '' },
    jeugdbesluitVoorbereidenSchema,
  );

export const biedBesluitAan = (aanvraag: string, versie: number): Promise<Jeugdhandeling<JeugdbesluitVoorbereiden>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/aanbieden`, { versie }, jeugdbesluitVoorbereidenSchema);

/** De brief van een vastgesteld besluit; de API vraagt eerst opnieuw wie het gezag heeft, en legt het openen vast. */
export const openBesluitbrief = (aanvraag: string): Promise<Jeugdhandeling<Besluitbrief>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/brief`, undefined, besluitbriefSchema);

/** De dag waarop de brief op de post ging; daarmee is het besluit bekendgemaakt. Niet terug te draaien. */
export const legVerzendingVast = (aanvraag: string, dag: string): Promise<Jeugdhandeling<JeugdbesluitVerzonden>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/verzending`, { dag }, jeugdbesluitVerzondenSchema);

/** Wat nu op vaststellen wacht; een auditregel per aanvraag met het doel `jeugdbesluit nemen`. */
export async function haalJeugdbesluiten(): Promise<Jeugdbesluiten> {
  return json(await haal('/api/jeugd/besluiten'), jeugdbesluitenSchema);
}

/**
 * Eén besluit ter vaststelling. `weg`: het is al bekendgemaakt of ligt weer bij de consulent (409); undefined als het er voor
 * jou niet is (404).
 */
export async function haalJeugdbesluit(aanvraag: string): Promise<JeugdbesluitTerVaststelling | 'weg' | undefined> {
  const antwoord = await haal(terVaststelling(aanvraag));
  if (antwoord.status === 404) return undefined;
  if (antwoord.status === 409) return 'weg';
  return json(antwoord, jeugdbesluitTerVaststellingSchema);
}

/**
 * Vaststellen, met het portaal meteen ook bekendmaken, met de versies van het concept en de beoordeling die het scherm toonde; de API
 * vraagt dan opnieuw wie het gezag heeft.
 */
export const stelJeugdbesluitVast = (
  aanvraag: string,
  { versie, beoordelingsversie }: Pick<JeugdbesluitTerVaststelling, 'versie' | 'beoordelingsversie'>,
): Promise<Jeugdhandeling<JeugdbesluitVastgesteld>> =>
  stuurHandeling(
    'POST',
    `${terVaststelling(aanvraag)}/vaststellen`,
    { versie, beoordelingsversie },
    jeugdbesluitVastgesteldSchema,
  );

/** Terug naar de consulent, met waarom en met dezelfde versies; niet bij een zaak die de besluitvormer zelf voorbereidde (R-043). */
export const stuurJeugdbesluitTerug = (
  aanvraag: string,
  { versie, beoordelingsversie }: Pick<JeugdbesluitTerVaststelling, 'versie' | 'beoordelingsversie'>,
  reden: string,
): Promise<Jeugdhandeling<JeugdbesluitTeruggestuurd>> =>
  stuurHandeling(
    'POST',
    `${terVaststelling(aanvraag)}/terugsturen`,
    { versie, beoordelingsversie, reden },
    jeugdbesluitTeruggestuurdSchema,
  );
