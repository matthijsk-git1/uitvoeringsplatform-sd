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
import {
  buitenDezeRondeSchema,
  gevraagdSchema,
  gezagHoudtTegenSchema,
  gezagsdragersSchema,
  toetsHoudtTegenSchema,
  toetsSchema,
  toetsvragenSchema,
  verwijzertypeSchema,
} from './verwijzing';
import { stuurHandeling } from './handeling';
import type { Jeugdhandeling } from './jeugdhandeling';
import { haal } from '../sessie';
import {
  AANVULTEKST_DELEN,
  aanvulstandSchema,
  type Aanvulvraag,
  AFWIJZINGSGRONDEN,
  type Afwijzingsgrond,
  gevraagdStukSchema,
  NIET_BEHANDELEN_DELEN,
  type Reactieweg,
  REACTIEWEGEN,
  type Stukinvoer,
  UITKOMSTEN,
  type Uitstelweg,
  UITSTELWEGEN,
} from './besluit';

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

const grondSchema = z.enum(AFWIJZINGSGRONDEN);
const kanaalSchema = z.enum(['portaal', 'post']);

const inhoud = {
  /** Alleen bij een afwijzing (R-093). De aanbieder, de datums en de omvang hieronder zijn alleen bij een toekenning gevuld. */
  afwijzing: z
    .object({
      gronden: z.array(grondSchema),
      gevraagd: z.string().nullable(),
      gevraagdOp: z.array(z.string()),
      steuntOpAfwijkendeGegevens: z.boolean().nullable(),
    })
    .strict()
    .nullable(),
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

/** Een vraag aan de ouder om te reageren vóór een afwijzing, met zijn reactie (R-094). */
const reactieverzoekSchema = z
  .object({
    afwijking: z.string(),
    gevraagdOp: z.string(),
    uiterlijk: z.string(),
    kanaal: kanaalSchema,
    /** Er is nog geen reactie, en de laatste dag is niet voorbij. */
    open: z.boolean(),
    /** Bij een brief: kon de consulent haar op tijd openen? Zo niet, dan telt de vraag niet. */
    verstuurd: z.boolean(),
    reactie: z
      .object({ gereageerdOp: z.string(), weg: z.enum(REACTIEWEGEN), inhoud: z.string() })
      .strict()
      .nullable(),
  })
  .strict();

/** De laatste vraag om een aanvulling van de aanvraag, met wat er binnenkwam (R-094). */
const aanvullingSchema = z
  .object({
    stand: aanvulstandSchema,
    stukken: z.array(gevraagdStukSchema),
    /** Bij een brief de dag waarop ze voor het eerst openging, als dat al gebeurde. */
    gevraagdOp: z.string(),
    uiterlijk: z.string(),
    kanaal: kanaalSchema,
    /** Bij een brief: kon de consulent haar openen? Zo niet, dan telt de vraag nog niet. */
    verstuurd: z.boolean(),
    /** De brief ging nooit open en er is geen tijd meer: de consulent mag het opnieuw vragen. */
    opnieuw: z.boolean(),
    /** Tot en met welke dag een besluit om de aanvraag niet te behandelen bekend kan worden; null als dat vandaag niet kan. */
    nietBehandelenTotEnMet: z.string().nullable(),
  })
  .strict();

/** Het besluit zoals het is vastgesteld: een momentopname. Wat elk besluit heeft, wat ook de uitkomst is. */
const besluitdelenSchema = z
  .object({
    sjabloonversie: z.string(),
    dagtekening: z.string(),
    aanvraagdatum: z.string(),
    voorziening: z.string(),
    kind: z.string(),
    besluit: z.string(),
    motivering: z.string(),
    wettelijkVoorschrift: z.string(),
    rechtsmiddelen: z.string(),
    namens: z.string(),
    mandaatbesluit: z.string(),
  })
  .strict();
/** Een toekenning noemt haar uitkomst niet: zo staan ook de besluiten van vóór R-093 vast. */
const toekenningSchema = besluitdelenSchema
  .extend({
    uitkomst: z.undefined().optional(),
    aanbieder: z.string(),
    ingangsdatum: z.string(),
    einddatum: z.string(),
    omvang: z.object({ volume: z.number(), eenheid: z.string(), frequentie: z.string() }).strict(),
    /** Alleen na een verwijzing (R-114 van jeugd): wat voor arts er verwees, en wat de aanbieder vroeg als het besluit daarvan afwijkt. */
    naVerwijzing: z.object({ verwijzer: verwijzertypeSchema, afwijking: z.string().nullable() }).strict().optional(),
  })
  .strict();
const afwijzingSchema = besluitdelenSchema
  .extend({
    uitkomst: z.literal('afwijzing'),
    gronden: z.array(z.object({ grond: grondSchema, artikel: z.string(), uitleg: z.string() }).strict()),
    gevraagd: z.string().nullable(),
  })
  .strict();
const nietBehandelenSchema = besluitdelenSchema
  .extend({ uitkomst: z.literal('niet behandelen'), ...NIET_BEHANDELEN_DELEN })
  .strict();

/** De laatste dag voor bezwaar is er pas als het besluit is bekendgemaakt. */
const bezwaar = { bezwaarTot: z.string() };
const bekendgemaaktBesluitSchema = z.union([
  toekenningSchema.extend(bezwaar).strict(),
  afwijzingSchema.extend(bezwaar).strict(),
  nietBehandelenSchema.extend(bezwaar).strict(),
]);

/** De brief met een vastgesteld besluit, per uitkomst vaste velden zoals in de API: zonder adres, en nog zonder laatste dag voor bezwaar. */
const kop = { zaaknummer: z.string(), aan: z.string() };
export const besluitbriefSchema = z.union([
  toekenningSchema.extend(kop).strict(),
  afwijzingSchema.extend(kop).strict(),
  nietBehandelenSchema.extend(kop).strict(),
]);

/** `BESLUIT_VOORBEREIDEN_VELDEN` in de API. */
export const jeugdbesluitVoorbereidenSchema = z
  .object({
    aanvraag: z.string(),
    zaaknummer: z.string(),
    datumVanOntvangst: z.string(),
    /** De uiterste beslisdatum, met het uitstel erbij (R-038, R-094). */
    beslissing: beslissingSchema,
    stand: besluitstandSchema,
    /** Het concept was aangeboden, maar daarna wijzigde de gemeente wie er ondertekent: opnieuw aanbieden (R-043). */
    inrichtingVeranderd: z.boolean(),
    /** Het concept was aangeboden, maar daarna wijzigde de gemeente de productcode van deze aanbieder (R-043). */
    aanbodVeranderd: z.boolean(),
    /** Het concept was aangeboden, maar de ingangsdatum ligt na de laatste dag van de aanbieder of het product (R-043). */
    productBeeindigd: z.boolean(),
    /** Het concept was aangeboden, maar daarna kwam er een gevraagd stuk binnen (R-094). */
    aanvullingOntvangen: z.boolean(),
    /** Aangeboden was om de aanvraag niet te behandelen, en dat kan niet meer (R-094). */
    nietBehandelenVoorbij: z.boolean(),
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
    /** Null zolang er niets is opgeslagen: het systeem stelt geen uitkomst voor (R-093). */
    uitkomst: z.enum(UITKOMSTEN).nullable(),
    ...inhoud,
    /** De gronden voor een afwijzing met hun artikel, en of ze hier kunnen (R-093). */
    afwijzingsgronden: z.array(z.object({ grond: grondSchema, artikel: z.string(), kan: z.boolean() }).strict()),
    /** De oudste eerst (R-094). */
    reactieverzoeken: z.array(reactieverzoekSchema),
    /** Waarom de afwijzing nog niet kan worden aangeboden (R-094). */
    eerstReageren: z
      .enum(['reactie nog niet gevraagd', 'reactiebrief nog niet geopend', 'reactie afwachten'])
      .nullable(),
    /** Null als er niet om een aanvulling is gevraagd (R-094). */
    aanvulling: aanvullingSchema.nullable(),
    /** Het uitstel waarmee de ouder instemde: op die dagen staat de beslistermijn stil (R-094). */
    uitstel: z.array(
      z
        .object({ ingestemdOp: z.string(), weg: z.enum(UITSTELWEGEN), eersteDag: z.string(), laatsteDag: z.string() })
        .strict(),
    ),
    /** Alleen voor het bericht aan de aanbieder; de besluitvormer ziet het niet. */
    telefoonOuder: z.string().nullable(),
    /** Alleen na een verwijzing: de ouder met gezag die met de toewijzing meegaat, als de consulent die koos (R-114). */
    gezagsdrager: z.string().nullable(),
    /** Alleen na een verwijzing (`BESLUIT_NA_VERWIJZING_VELDEN` in de API). */
    verwijzing: z
      .object({
        gevraagd: gevraagdSchema,
        onbeantwoord: toetsvragenSchema,
        toetsHoudtTegen: toetsHoudtTegenSchema,
        gezagHoudtTegen: gezagHoudtTegenSchema,
        buitenDezeRonde: buitenDezeRondeSchema,
        gezagsdragers: gezagsdragersSchema,
        /** Leeg als er niets te kiezen is. */
        teKiezenGezagsdragers: z.array(z.object({ id: z.string(), naam: z.string() }).strict()),
      })
      .strict()
      .nullable(),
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

/** `JEUGDBESLUIT_TER_VASTSTELLING_VELDEN` in de API; de aanbieder is hier een naam, en null bij een afwijzing. */
export const jeugdbesluitTerVaststellingSchema = regelSchema
  .extend({
    versie: z.number().int(),
    beoordelingsversie: z.number().int(),
    concept: z.object({ uitkomst: z.enum(UITKOMSTEN), ...inhoud }).strict(),
    /** Wat de consulent aan de ouder vroeg, en wat die zei (R-094). */
    reactieverzoeken: z.array(reactieverzoekSchema),
    /** Wat er ontbrak, en wat er binnenkwam (R-094). */
    aanvulling: aanvullingSchema.nullable(),
    vast: vastSchema,
    beoordeling: beoordelingsdelenSchema,
    kind: kindSchema,
    /** Null na een verwijzing (R-111). */
    aanvrager: aanvragerSchema.nullable(),
    /** Alleen na een verwijzing (`VERWIJZING_TER_VASTSTELLING_VELDEN` in de API): zonder het commentaar van de aanbieder en de naam van de arts. */
    verwijzing: z
      .object({
        verwijzer: verwijzertypeSchema,
        gevraagd: gevraagdSchema,
        /** In één zin wat de aanbieder vroeg, als het concept daarvan afwijkt. */
        afwijking: z.string().nullable(),
        toets: toetsSchema,
        /** De namen van wie de brief krijgt. */
        gezagsdragers: z.array(z.string()),
      })
      .strict()
      .nullable(),
    gezag: gezagSchema,
    andereOuder: andereOuderSchema,
    woonplaats: woonplaatsSchema,
    /** Per post maakt vaststellen het besluit nog niet bekend. */
    kanaal: kanaalSchema,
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
export type Besluitinvoer = Toekenningsinvoer | Afwijzingsinvoer | NietBehandeleninvoer;

export interface Toekenningsinvoer {
  uitkomst: 'toekenning';
  aanbieder: string;
  motivering: string;
  ingangsdatum: string;
  einddatum: string;
  omvang: { volume: number | null; eenheid: string; frequentie: string };
  telefoonOuder: string;
  /** Alleen na een verwijzing, als er te kiezen is (R-114). */
  gezagsdrager?: string;
  /** Leeg: de toewijzing gaat als bericht naar de aanbieder. */
  redenNietViaBerichtenverkeer: string;
  /** Aan als er een reden is ingevuld (R-044). */
  nietViaBerichtenverkeer: boolean;
}

export interface Afwijzingsinvoer {
  uitkomst: 'afwijzing';
  motivering: string;
  afwijzing: {
    gronden: Afwijzingsgrond[];
    /** Alleen bij `werkt niet mee`. */
    gevraagd?: string;
    gevraagdOp?: string[];
    steuntOpAfwijkendeGegevens: boolean | null;
  };
}

/** Wat er ontbreekt, komt uit de vraag om een aanvulling (R-094). */
export interface NietBehandeleninvoer {
  uitkomst: 'niet behandelen';
  motivering: string;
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
  stuurHandeling('PUT', pad(aanvraag), { versie, ...invoer }, jeugdbesluitVoorbereidenSchema);

export const biedBesluitAan = (aanvraag: string, versie: number): Promise<Jeugdhandeling<JeugdbesluitVoorbereiden>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/aanbieden`, { versie }, jeugdbesluitVoorbereidenSchema);

/** De brief van een vastgesteld besluit; de API vraagt eerst opnieuw wie het gezag heeft, en legt het openen vast. */
export const openBesluitbrief = (aanvraag: string): Promise<Jeugdhandeling<Besluitbrief>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/brief`, undefined, besluitbriefSchema);

/** De brief aan één ouder met gezag, na een verwijzing (R-114); ook hier eerst de vraag aan de gezagsbron. */
export const openBriefAanOuder = (aanvraag: string, ouder: string): Promise<Jeugdhandeling<Besluitbrief>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/brief/${encodeURIComponent(ouder)}`, undefined, besluitbriefSchema);

/** De dag waarop de brief op de post ging; daarmee is het besluit bekendgemaakt. Niet terug te draaien. */
export const legVerzendingVast = (aanvraag: string, dag: string): Promise<Jeugdhandeling<JeugdbesluitVerzonden>> =>
  stuurHandeling('POST', `${pad(aanvraag)}/verzending`, { dag }, jeugdbesluitVerzondenSchema);

/** De ouder is om een reactie gevraagd (`REACTIE_GEVRAAGD_VELDEN` in de API). */
export const jeugdreactieGevraagdSchema = z
  .object({ id: z.string(), uiterlijk: z.string(), kanaal: kanaalSchema })
  .strict();
export const jeugdreactieVastgelegdSchema = z.object({ id: z.string(), gereageerdOp: z.string() }).strict();
/** De datum is null als het nieuwe einde niet te bepalen is (ADR-0015). */
export const jeugduitstelVastgelegdSchema = z.object({ id: z.string(), uitersteDatum: z.string().nullable() }).strict();

/** De vraag om een reactie om af te drukken (`JEUGDREACTIEBRIEF_VELDEN` in de API): zonder adres. */
export const jeugdreactiebriefSchema = z
  .object({
    zaaknummer: z.string(),
    aan: z.string(),
    dagtekening: z.string(),
    aanleiding: z.string(),
    afwijking: z.string(),
    uiterlijk: z.string(),
    hoe: z.string(),
    gevolg: z.string(),
    aanvraagdatum: z.string(),
    voorziening: z.string(),
    kind: z.string(),
  })
  .strict();
export type Jeugdreactiebrief = z.infer<typeof jeugdreactiebriefSchema>;

/** De ouder vragen te reageren op gegevens die afwijken van wat hij zelf gaf (R-094); de API vraagt eerst opnieuw wie het gezag heeft. */
export const vraagJeugdreactie = (aanvraag: string, invoer: { afwijking: string; uiterlijk: string }) =>
  stuurHandeling('POST', `${pad(aanvraag)}/reactieverzoek`, invoer, jeugdreactieGevraagdSchema);

/** De vraag openen om af te drukken; ook hier eerst de toets op het gezag. */
export const openJeugdreactiebrief = (aanvraag: string) =>
  stuurHandeling('POST', `${pad(aanvraag)}/reactieverzoek/brief`, undefined, jeugdreactiebriefSchema);

/** `vraag` is de hoeveelste vraag het scherm toonde; is er een nieuwere, dan weigert de API. */
export const legJeugdreactieVast = (
  aanvraag: string,
  invoer: { vraag: number; dag: string; weg: Reactieweg; inhoud: string },
) => stuurHandeling('POST', `${pad(aanvraag)}/reactie`, invoer, jeugdreactieVastgelegdSchema);

/** De ouder stemde schriftelijk in met uitstel: de beslistermijn staat op die dagen stil (R-094). */
export const legJeugduitstelVast = (
  aanvraag: string,
  invoer: { ingestemdOp: string; weg: Uitstelweg; eersteDag: string; laatsteDag: string },
) => stuurHandeling('POST', `${pad(aanvraag)}/uitstel`, invoer, jeugduitstelVastgelegdSchema);

/** De ouder is om een aanvulling gevraagd (R-094; `JEUGDAANVULLING_GEVRAAGD_VELDEN` in de API). */
export const jeugdaanvullingGevraagdSchema = jeugdreactieGevraagdSchema;
export const jeugdstukVastgelegdSchema = z
  .object({ id: z.string(), ontvangenOp: z.string(), stand: aanvulstandSchema })
  .strict();

/** De vraag om een aanvulling om af te drukken: zonder adres. */
export const jeugdaanvulbriefSchema = z
  .object({
    zaaknummer: z.string(),
    aan: z.string(),
    ...AANVULTEKST_DELEN,
    aanvraagdatum: z.string(),
    voorziening: z.string(),
    kind: z.string(),
  })
  .strict();
export type Jeugdaanvulbrief = z.infer<typeof jeugdaanvulbriefSchema>;

/** De ouder vragen om wat er ontbreekt (R-094); de API vraagt eerst opnieuw wie het gezag heeft. */
export const vraagJeugdaanvulling = (aanvraag: string, invoer: Aanvulvraag) =>
  stuurHandeling('POST', `${pad(aanvraag)}/aanvulverzoek`, invoer, jeugdaanvullingGevraagdSchema);

/** De vraag openen om af te drukken; ook hier eerst de toets op het gezag. */
export const openJeugdaanvulbrief = (aanvraag: string) =>
  stuurHandeling('POST', `${pad(aanvraag)}/aanvulverzoek/brief`, undefined, jeugdaanvulbriefSchema);

/** Een gevraagd stuk is er. Niet terug te draaien. */
export const legJeugdstukVast = (aanvraag: string, invoer: Stukinvoer) =>
  stuurHandeling('POST', `${pad(aanvraag)}/aanvulling`, invoer, jeugdstukVastgelegdSchema);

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
