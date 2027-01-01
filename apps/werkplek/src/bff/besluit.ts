import { z } from 'zod';
import { metPeildatum } from '../adres';
import { CSRF, json, opnieuwNa } from './basis';
import { cliëntSchema } from './client';
import { zaakkopSchema } from './werkvoorraad';
import { type Intrekweg, intrekwegSchema } from './intrekking';
import { haal } from '../sessie';

// De aanvraag en de beschikking (R-025, R-028 tot en met R-030; ADR-0037): het scherm Besluit voorbereiden (W6) van
// de consulent, en het scherm Besluiten van de toetser en de besluitvormer (PL6). De API leidt de stand af en zegt
// wat ontbreekt; de werkplek rekent niets uit.

const voorzieningSchema = z.object({ id: z.string(), naam: z.string() });

/** De aanvraag zoals voorbereider, toetser en besluitvormer haar zien (`AanvraagInBeschikking` in de API). */
const aanvraagSchema = z.object({
  id: z.string(),
  melding: z.string(),
  aanvraagdatum: z.string(),
  weg: z.string(),
  voorziening: voorzieningSchema,
  /** De einddatum is null als ze niet te bepalen is (ADR-0015, aanvulling 2026-12-22). */
  beslistermijn: z.object({
    einddatum: z.string().nullable(),
    uitleg: z.string(),
    /** De gemeente wacht op een aanvulling (R-090): er is dan nog geen einddatum. */
    staatStil: z.boolean(),
  }),
});

/**
 * Wie de hulp levert, en met welk product (`AanbodInBeschikking` in de API; R-028, R-031). Null als de gemeente dat voor deze
 * voorziening nog niet instelde.
 */
const aanbodSchema = z.object({ aanbieder: z.string(), naam: z.string(), categorie: z.string(), code: z.string() });
export type Aanbod = z.infer<typeof aanbodSchema>;

/** De uitkomst die de consulent kiest (R-088 en R-090); het systeem stelt er geen voor. */
export const UITKOMSTEN = ['toekenning', 'afwijzing', 'niet behandelen'] as const;
export type Besluituitkomst = (typeof UITKOMSTEN)[number];

/** De vaste lijst met gronden van een afwijzing (R-088). */
export const AFWIJZINGSGRONDEN = ['eigen mogelijkheden', 'andere wet', 'andere gemeente', 'werkt niet mee'] as const;
const grondSchema = z.enum(AFWIJZINGSGRONDEN);
export type Afwijzingsgrond = z.infer<typeof grondSchema>;

export const VERPLICHTE_DELEN = [
  'motivering',
  'ingangsdatum',
  'einddatum',
  'omvang',
  'gronden',
  'gevraagd',
  'gevraagdOp',
  'steuntOpAfwijkendeGegevens',
] as const;
const deelSchema = z.enum(VERPLICHTE_DELEN);
export type VerplichtDeel = z.infer<typeof deelSchema>;

/**
 * De eenheden en frequenties van een omvang: de lijsten van de API (R-028, R-031; iWmo 3.2). Een andere waarde weigert
 * de API met 422.
 */
export const EENHEDEN = ['minuut', 'uur', 'etmaal', 'dagdeel', 'stuks (output)', 'euro', 'stuks (inspanning)'] as const;
export const FREQUENTIES = ['per dag', 'per week', 'per maand', 'totaal'] as const;

const conceptSchema = z.object({
  versie: z.number().int(),
  uitkomst: z.enum(UITKOMSTEN),
  /** Alleen bij een afwijzing (R-088). De datums, de omvang en de reden hieronder zijn alleen bij een toekenning gevuld. */
  afwijzing: z
    .object({
      gronden: z.array(grondSchema),
      gevraagd: z.string().nullable(),
      gevraagdOp: z.array(z.string()),
      steuntOpAfwijkendeGegevens: z.boolean().nullable(),
    })
    .nullable(),
  motivering: z.string().nullable(),
  ingangsdatum: z.string().nullable(),
  einddatum: z.string().nullable(),
  omvang: z.object({
    volume: z.number().nullable(),
    eenheid: z.string().nullable(),
    frequentie: z.string().nullable(),
  }),
  /** Niet null: de toewijzing gaat niet via het berichtenverkeer (R-031). Het scherm daarvoor volgt (stap C6). */
  redenNietViaBerichtenverkeer: z.string().nullable(),
  opgeslagenOp: z.string(),
  ontbreekt: z.array(deelSchema),
});

/** De vaste blokken van het sjabloon (R-028): de consulent leest ze, en vult ze niet in. */
const vastSchema = z.object({
  sjabloonversie: z.string(),
  aanvraagdatum: z.string(),
  voorziening: voorzieningSchema,
  /** Null zolang er geen concept is. */
  uitkomst: z.string().nullable(),
  wettelijkVoorschrift: z.string(),
  rechtsmiddelen: z.string(),
  namens: z.string().nullable(),
  mandaatbesluit: z.string().nullable(),
  verslag: z.object({ versie: z.number().int(), verstrektOp: z.string() }).nullable(),
});

const standSchema = z.enum([
  'concept',
  'wacht op toets',
  'teruggestuurd',
  'wacht op vaststellen',
  /** Na het aanbieden veranderde het verslag, of de toets of de ondertekening van de gemeente: opnieuw aanbieden (R-028). */
  'aanbieding vervallen',
  /** Zonder instemming met het portaal: vastgesteld, en de brief moet nog op de post (R-030). */
  'vastgesteld, nog te versturen',
  'bekendgemaakt',
  /** De inwoner trok de aanvraag in: er komt geen besluit (R-048). */
  'ingetrokken',
  /** De gemeente stuurde de zaak door, of sloot haar (R-091 en R-092): er komt geen besluit. */
  'doorgestuurd',
  'gesloten',
]);

/** Hoe de beschikking de inwoner bereikt (R-030): als bericht in het portaal, of per post zonder instemming daarmee. */
const kanaalSchema = z.enum(['portaal', 'post']);

export type Stand = z.infer<typeof standSchema>;

/** De afgeleide stand van een bericht voor de aanbieder (ADR-0038, optie 2A). */
const berichtSchema = z.object({
  aanleiding: z.enum(['bekendmaking', 'opnieuw versturen']),
  gemaaktOp: z.string(),
  stand: z.enum(['te versturen', 'wacht op retour', 'goedgekeurd', 'afgekeurd']),
  retourcodes: z.array(z.string()),
  /** Wanneer de laatste poging begon waarvan niet vaststaat of het bericht aankwam (AUD-044), of null. */
  uitkomstOnbekendOp: z.string().nullable(),
});

const toewijzingSchema = z.object({
  toewijzingsnummer: z.number().int(),
  aanbieder: z.string(),
  redenNietViaBerichtenverkeer: z.string().nullable(),
  berichten: z.array(berichtSchema),
});

export type Toewijzing = z.infer<typeof toewijzingSchema>;
export type BerichtVoorAanbieder = z.infer<typeof berichtSchema>;

/** Hoe de inwoner reageerde, en hoe hij instemde met uitstel (R-089); de lijsten van de API. */
export const REACTIEWEGEN = ['brief', 'e-mail', 'telefoon', 'balie'] as const;
export type Reactieweg = (typeof REACTIEWEGEN)[number];
export const UITSTELWEGEN = ['brief', 'e-mail'] as const;
export type Uitstelweg = (typeof UITSTELWEGEN)[number];

/** Een vraag aan de inwoner om te reageren vóór een afwijzing, met zijn reactie (R-089). */
const reactieverzoekSchema = z.object({
  afwijking: z.string(),
  gevraagdOp: z.string(),
  uiterlijk: z.string(),
  kanaal: kanaalSchema,
  /** Er is nog geen reactie, en de laatste dag is niet voorbij. */
  open: z.boolean(),
  reactie: z.object({ gereageerdOp: z.string(), weg: z.enum(REACTIEWEGEN), inhoud: z.string() }).nullable(),
});
export type Reactieverzoek = z.infer<typeof reactieverzoekSchema>;

/** Een stuk waar de gemeente om vroeg; `stuk` is zijn plek in de vraag, vanaf 1. */
export const gevraagdStukSchema = z
  .object({
    stuk: z.number().int(),
    omschrijving: z.string(),
    /** Null zolang het er niet is. */
    ontvangenOp: z.string().nullable(),
    weg: z.enum(REACTIEWEGEN).nullable(),
  })
  .strict();
export const AANVULSTANDEN = ['wacht', 'compleet', 'termijn verstreken'] as const;
/** De stand nadat er een stuk is vastgelegd. */
export const aanvulstandSchema = z.enum(AANVULSTANDEN);

/** De vraag om een aanvulling van de aanvraag (R-090): wat er ontbreekt, en wat er binnenkwam. */
const aanvullingSchema = z.object({
  stand: aanvulstandSchema,
  stukken: z.array(gevraagdStukSchema),
  gevraagdOp: z.string(),
  uiterlijk: z.string(),
  kanaal: kanaalSchema,
  /** Tot en met welke dag een besluit om de aanvraag niet te behandelen bekend kan worden; null als dat vandaag niet kan. */
  nietBehandelenTotEnMet: z.string().nullable(),
});
export type Aanvulling = z.infer<typeof aanvullingSchema>;

const zonderAanvraagSchema = z.object({
  zaaknummer: z.string(),
  cliënt: cliëntSchema,
  aanvraag: z.null(),
  voorzieningen: z.array(voorzieningSchema),
});

const metAanvraagSchema = z.object({
  zaaknummer: z.string(),
  cliënt: cliëntSchema,
  aanvraag: aanvraagSchema,
  toets: z.enum(['altijd', 'nooit']),
  /** Null zolang er geen concept is opgeslagen. */
  stand: standSchema.nullable(),
  /** Alleen in de stand `aanbieding vervallen`: wat er na het aanbieden veranderde. */
  vervallenDoor: z
    .enum([
      'verslag veranderd',
      'product beëindigd',
      'aanbod veranderd',
      'inrichting veranderd',
      'niet behandelen kan niet meer',
      'aanvulling ontvangen',
    ])
    .nullable(),
  aanbod: aanbodSchema.nullable(),
  /** De laatste dag waarop de voorziening nog kan ingaan, omdat het product of de aanbieder stopt; null zonder einde (R-028). */
  laatsteDag: z.string().nullable(),
  /** De eerste dag waarop de voorziening kan ingaan, als het concept een eerdere ingangsdatum heeft; anders null (R-075 van wmo-melding). */
  eersteDag: z.string().nullable(),
  vast: vastSchema,
  concept: conceptSchema.nullable(),
  /**
   * Tot het vaststellen: hoe de beschikking de inwoner bereikt als er nu wordt vastgesteld. Na het intrekken: hoe de bevestiging
   * hem bereikt.
   */
  kanaal: kanaalSchema,
  /** Na het vaststellen. Zolang de brief nog op de post moet, is er geen dag van bekendmaken en geen bezwaartermijn. */
  vastgesteld: z
    .object({ dagtekening: z.string(), bekendgemaaktOp: z.string().nullable(), bezwaarTot: z.string().nullable() })
    .nullable(),
  /** De inwoner trok de aanvraag in (R-048). */
  intrekking: z.object({ ingetrokkenOp: z.string(), weg: intrekwegSchema }).nullable(),
  /** De reden van de laatste toets, als die terugstuurde (R-029). */
  teruggestuurd: z.object({ reden: z.string(), op: z.string() }).nullable(),
  /** Na het bekendmaken: de toewijzing voor de aanbieder en de stand van haar berichten (R-031, R-032). */
  toewijzing: toewijzingSchema.nullish(),
  /** De gronden voor een afwijzing met hun artikel, en of ze bij deze voorziening kunnen (R-088). */
  afwijzingsgronden: z.array(z.object({ grond: grondSchema, artikel: z.string(), kan: z.boolean() })),
  /** De oudste eerst. */
  reactieverzoeken: z.array(reactieverzoekSchema),
  /** Waarom de afwijzing nog niet kan worden aangeboden (R-089). */
  eerstReageren: z.enum(['reactie nog niet gevraagd', 'reactie afwachten']).nullable(),
  /** Null als er niet om een aanvulling is gevraagd (R-090). */
  aanvulling: aanvullingSchema.nullable(),
  /** Het uitstel waarmee de inwoner instemde: op die dagen staat de beslistermijn stil. */
  uitstel: z.array(
    z.object({ ingestemdOp: z.string(), weg: z.enum(UITSTELWEGEN), eersteDag: z.string(), laatsteDag: z.string() }),
  ),
});

/**
 * `GET /api/meldingen/:id/beschikking`: zonder aanvraag alleen de lijst met voorzieningen (om een aanvraag te
 * registreren, R-025); met een aanvraag de vaste blokken, het concept en de afgeleide stand.
 */
export const beschikkingSchema = z.union([zonderAanvraagSchema, metAanvraagSchema]);
/** Alleen bij het ophalen: ook de stand en de termijn van de zaak, voor de kop (R-052). */
export const beschikkingMetKopSchema = z.union([
  zonderAanvraagSchema.extend({ zaakkop: zaakkopSchema }),
  metAanvraagSchema.extend({ zaakkop: zaakkopSchema }),
]);

export type Beschikking = z.infer<typeof beschikkingSchema>;
export type BeschikkingMetKop = z.infer<typeof beschikkingMetKopSchema>;
export type BeschikkingMetAanvraag = z.infer<typeof metAanvraagSchema>;
export type Aanvraag = z.infer<typeof aanvraagSchema>;
export type Concept = z.infer<typeof conceptSchema>;
export type VasteBlokken = z.infer<typeof vastSchema>;
export type Voorziening = z.infer<typeof voorzieningSchema>;

export const WEGEN = ['post', 'e-mail', 'balie'] as const;
export type Weg = (typeof WEGEN)[number];

/** Wat de consulent in het concept invult; leeg is null. */
export type Conceptinvoer = Toekenningsinvoer | Afwijzingsinvoer | NietBehandeleninvoer;

export interface Toekenningsinvoer {
  uitkomst: 'toekenning';
  motivering: string | null;
  ingangsdatum: string | null;
  einddatum: string | null;
  omvang: { volume: number | null; eenheid: string | null; frequentie: string | null };
  /** R-031: alleen met een reden; het scherm geeft door wat er al stond. */
  nietViaBerichtenverkeer?: boolean;
  redenNietViaBerichtenverkeer?: string | null;
}

export interface Afwijzingsinvoer {
  uitkomst: 'afwijzing';
  motivering: string | null;
  afwijzing: {
    gronden: Afwijzingsgrond[];
    /** Alleen bij `werkt niet mee`. */
    gevraagd?: string | null;
    gevraagdOp?: string[];
    steuntOpAfwijkendeGegevens: boolean | null;
  };
}

/** Wat er ontbreekt, komt uit de vraag om een aanvulling (R-090). */
export interface NietBehandeleninvoer {
  uitkomst: 'niet behandelen';
  motivering: string | null;
}

/**
 * De uitkomst van een wijzigend verzoek: gelukt met het antwoord, of geweigerd met de status, de vaste reden van een
 * 409 of 422 (het scherm leest de reden, nooit de zin; ADR-0028), wat ontbreekt, en bij een 503 na hoeveel seconden
 * opnieuw. Zonder antwoord is de status 0.
 */
export type Uitkomst<T> =
  { gelukt: T } | { status: number; reden: string; ontbreekt: OntbrekendDeel[]; opnieuwNa: number | null };

/** Bij vaststellen kan ook de instelling van de gemeente ontbreken (R-030). */
const ontbrekendSchema = z.enum([...VERPLICHTE_DELEN, 'functie', 'mandaatbesluit']);
export type OntbrekendDeel = z.infer<typeof ontbrekendSchema>;

const weigeringSchema = z.object({ reden: z.string().optional(), ontbreekt: z.array(ontbrekendSchema).optional() });

export async function uitkomst<T>(verzoek: Promise<Response>, schema: z.ZodType<T>): Promise<Uitkomst<T>> {
  let antwoord: Response;
  try {
    antwoord = await verzoek;
  } catch {
    return { status: 0, reden: '', ontbreekt: [], opnieuwNa: null };
  }
  if (antwoord.ok) return { gelukt: schema.parse(await antwoord.json()) };
  const lichaam = weigeringSchema.safeParse(await antwoord.json().catch(() => null));
  return {
    status: antwoord.status,
    reden: (lichaam.success && lichaam.data.reden) || '',
    ontbreekt: (lichaam.success && lichaam.data.ontbreekt) || [],
    opnieuwNa: antwoord.status === 503 ? opnieuwNa(antwoord) : null,
  };
}

export const post = (pad: string, body: unknown): Promise<Response> =>
  haal(pad, { method: 'POST', headers: { ...CSRF, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const vanMelding = (melding: string) => `/api/meldingen/${encodeURIComponent(melding)}`;
const vanAanvraag = (aanvraag: string) => `/api/besluiten/${encodeURIComponent(aanvraag)}`;

/** De beschikking bij een melding; undefined als de melding niet bestaat of niet aan jou is toegewezen (404). */
export async function haalBeschikking(melding: string, peildatum?: string): Promise<BeschikkingMetKop | undefined> {
  const antwoord = await haal(metPeildatum(`${vanMelding(melding)}/beschikking`, peildatum));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, beschikkingMetKopSchema);
}

/**
 * Een aanvraag registreren die per post, e-mail of aan de balie binnenkwam (`POST /api/meldingen/:id/aanvraag`,
 * R-025). Het antwoord (de ontvangstbevestiging) leest het scherm niet: het haalt de beschikking opnieuw op.
 */
export function registreerAanvraag(
  melding: string,
  invoer: { voorziening: string; weg: Weg; dagVanOntvangst: string },
): Promise<Uitkomst<unknown>> {
  return uitkomst(post(`${vanMelding(melding)}/aanvraag`, invoer), z.unknown());
}

/** Een versie van het concept opslaan; onvolledig mag (`PUT /api/meldingen/:id/beschikking/concept`, R-028). */
export function slaConceptOp(
  melding: string,
  invoer: Conceptinvoer,
  conceptversie: number | null,
): Promise<Uitkomst<Beschikking>> {
  return uitkomst(
    haal(`${vanMelding(melding)}/beschikking/concept`, {
      method: 'PUT',
      headers: { ...CSRF, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...invoer, conceptversie }),
    }),
    beschikkingSchema,
  );
}

/**
 * Wat er op het scherm stond: de versie van het concept en die van het verslag (null: er stond geen verslag). Beide gaan
 * mee met elke handeling; is er intussen een andere versie, dan weigert de API (R-028 tot en met R-030). Het scherm
 * haalt nooit stil een nieuwere versie op.
 */
export interface GezieneVersies {
  versie: number;
  verslagversie: number | null;
}

/**
 * De versies aanbieden die de consulent zag, met de aanbieder en het product die erbij stonden
 * (`POST /api/meldingen/:id/beschikking/aanbieden`). Wijzigde de gemeente die intussen, dan weigert de API.
 */
export function biedAan(
  melding: string,
  { aanbod, ...versies }: GezieneVersies & { aanbod: Aanbod | null },
): Promise<Uitkomst<Beschikking>> {
  const gezien = aanbod && { aanbieder: aanbod.aanbieder, categorie: aanbod.categorie, code: aanbod.code };
  return uitkomst(
    post(`${vanMelding(melding)}/beschikking/aanbieden`, { ...versies, aanbod: gezien }),
    beschikkingSchema,
  );
}

/** Eén regel van de lijst Besluiten: vaste velden zonder inhoud (`BESLUIT_IN_DE_LIJST_VELDEN` in de API). */
const besluitInDeLijstSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  zaaknummer: z.string(),
  voorziening: z.string(),
  uitersteDatum: z.string().nullable(),
  stand: z.enum(['wacht op toets', 'wacht op vaststellen']),
});

export const besluitenSchema = z.object({ besluiten: z.array(besluitInDeLijstSchema) });
export type Besluiten = z.infer<typeof besluitenSchema>;

/** Wat de toetser en de besluitvormer van één zaak zien: de aanvraag, het laatst verstrekte verslag en het concept. */
export const besluitSchema = z.object({
  zaaknummer: z.string(),
  aanvraag: aanvraagSchema,
  stand: standSchema,
  aanbod: aanbodSchema.nullable(),
  vast: vastSchema,
  concept: conceptSchema,
  verslag: z
    .object({
      versie: z.number().int(),
      verstrektOp: z.string(),
      onderwerpen: z.array(
        z.object({
          letter: z.string(),
          inhoud: z.string().nullable(),
          nietVanToepassingReden: z.string().nullable(),
          herkomst: z.string().nullable(),
        }),
      ),
    })
    .nullable(),
  /** Hoeveel correctieverzoeken van de inwoner bij het verslag nog openstaan (R-017, R-029); zonder de tekst. */
  openCorrectieverzoeken: z.number().int().nonnegative(),
  /** Voor de besluitvormer: hoe de beschikking de inwoner bereikt. Null voor de toetser. */
  kanaal: kanaalSchema.nullable(),
  /** Bij een afwijzing: wat de inwoner is gevraagd, en wat hij zei (R-089). */
  reactieverzoeken: z.array(reactieverzoekSchema),
  /** Wat er ontbrak, en wat er binnenkwam (R-090). */
  aanvulling: aanvullingSchema.nullable(),
});
export type Besluit = z.infer<typeof besluitSchema>;

/** Na vaststellen (R-030): vaste velden, zonder de tekst van de beschikking. Via het portaal meteen bekendgemaakt. */
export const vastgesteldSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  zaaknummer: z.string(),
  stand: z.enum(['vastgesteld, nog te versturen', 'bekendgemaakt']),
  dagtekening: z.string(),
  /** Null als de brief nog op de post moet. */
  bekendgemaaktOp: z.string().nullable(),
  /** Null als het einde van de beslistermijn niet te bepalen is; of het op tijd was, blijkt pas bij het bekendmaken. */
  uitersteDatum: z.string().nullable(),
  binnenBeslistermijn: z.boolean().nullable(),
});
export type Vastgesteld = z.infer<typeof vastgesteldSchema>;

export async function haalBesluiten(): Promise<Besluiten> {
  return json(await haal('/api/besluiten'), besluitenSchema);
}

/** Eén zaak; undefined als ze niet (meer) op jouw rol wacht of niet bestaat (404). */
export async function haalBesluit(aanvraag: string): Promise<Besluit | undefined> {
  const antwoord = await haal(vanAanvraag(aanvraag));
  if (antwoord.status === 404) return undefined;
  return json(antwoord, besluitSchema);
}

export function keurGoed(aanvraag: string, gezien: GezieneVersies): Promise<Uitkomst<Besluit>> {
  return uitkomst(post(`${vanAanvraag(aanvraag)}/goedkeuren`, gezien), besluitSchema);
}

export function stuurTerug(aanvraag: string, gezien: GezieneVersies, reden: string): Promise<Uitkomst<Besluit>> {
  return uitkomst(post(`${vanAanvraag(aanvraag)}/terugsturen`, { ...gezien, reden }), besluitSchema);
}

export function stelVast(aanvraag: string, gezien: GezieneVersies): Promise<Uitkomst<Vastgesteld>> {
  return uitkomst(post(`${vanAanvraag(aanvraag)}/vaststellen`, gezien), vastgesteldSchema);
}

/** Wat in elke brief met een beschikking staat: zonder adres, en zonder laatste dag voor bezwaar. */
const briefSchema = z.object({
  aanvraag: z.string(),
  zaaknummer: z.string(),
  aan: z.string(),
  sjabloonversie: z.string(),
  dagtekening: z.string(),
  aanvraagdatum: z.string(),
  voorziening: voorzieningSchema,
  besluit: z.string(),
  motivering: z.string(),
  wettelijkVoorschrift: z.string(),
  rechtsmiddelen: z.string(),
  namens: z.string(),
  mandaatbesluit: z.string(),
  verslag: z.object({ versie: z.number().int(), verstrektOp: z.string() }).nullable(),
});
/** Wat er in een besluit staat om de aanvraag niet te behandelen (`NIET_BEHANDELEN_VELDEN` in de API). */
export const NIET_BEHANDELEN_DELEN = {
  ontbreekt: z.array(z.string()),
  gevraagdOp: z.string(),
  uiterlijk: z.string(),
  nieuweAanvraag: z.string(),
};
/** De brief met de vastgestelde beschikking: per uitkomst vaste velden, zoals in de API. */
export const beschikkingbriefSchema = z.discriminatedUnion('uitkomst', [
  briefSchema.extend({
    uitkomst: z.literal('toekenning in natura'),
    ingangsdatum: z.string(),
    einddatum: z.string(),
    omvang: z.object({ volume: z.number(), eenheid: z.string(), frequentie: z.string() }),
  }),
  briefSchema.extend({
    uitkomst: z.literal('afwijzing'),
    gronden: z.array(z.object({ grond: grondSchema, artikel: z.string(), uitleg: z.string() })),
    gevraagd: z.string().nullable(),
  }),
  briefSchema.extend({ uitkomst: z.literal('niet behandelen'), ...NIET_BEHANDELEN_DELEN }),
]);
export type Beschikkingbrief = z.infer<typeof beschikkingbriefSchema>;

/** De verzending is vastgelegd: de beschikking is bekendgemaakt op de dag van verzending. */
export const beschikkingVerzondenSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  verzondenOp: z.string(),
  bezwaarTot: z.string(),
  uitersteDatum: z.string().nullable(),
  binnenBeslistermijn: z.boolean().nullable(),
});
export type BeschikkingVerzonden = z.infer<typeof beschikkingVerzondenSchema>;

/** De brief openen om af te drukken (`POST /api/meldingen/:id/beschikking/brief`); de API legt het openen vast. */
export function openBrief(melding: string): Promise<Uitkomst<Beschikkingbrief>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/brief`, {}), beschikkingbriefSchema);
}

/** De dag waarop de brief op de post ging (`POST /api/meldingen/:id/beschikking/verzending`). Niet terug te draaien. */
export function legVerzendingVast(melding: string, dag: string): Promise<Uitkomst<BeschikkingVerzonden>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/verzending`, { dag }), beschikkingVerzondenSchema);
}

/** De inwoner is om een reactie gevraagd (`REACTIE_GEVRAAGD_VELDEN` in de API). */
export const reactieGevraagdSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  uiterlijk: z.string(),
  kanaal: kanaalSchema,
});
export const reactieVastgelegdSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  gereageerdOp: z.string(),
});
export const uitstelVastgelegdSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  /** Null als het nieuwe einde niet te bepalen is (ADR-0015). */
  uitersteDatum: z.string().nullable(),
});

/** De vraag om een reactie om af te drukken (`REACTIEBRIEF_VELDEN` in de API): zonder adres. */
export const reactiebriefSchema = z.object({
  zaaknummer: z.string(),
  aan: z.string(),
  dagtekening: z.string(),
  aanvraagdatum: z.string(),
  voorziening: voorzieningSchema,
  aanleiding: z.string(),
  afwijking: z.string(),
  uiterlijk: z.string(),
  hoe: z.string(),
  gevolg: z.string(),
});
export type Reactiebrief = z.infer<typeof reactiebriefSchema>;

/** De inwoner vragen te reageren op gegevens die afwijken van wat hij zelf gaf (R-089). */
export function vraagReactie(
  melding: string,
  invoer: { afwijking: string; uiterlijk: string },
): Promise<Uitkomst<z.infer<typeof reactieGevraagdSchema>>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/reactieverzoek`, invoer), reactieGevraagdSchema);
}

/** De vraag openen om af te drukken; de API legt het openen vast. */
export function openReactiebrief(melding: string): Promise<Uitkomst<Reactiebrief>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/reactieverzoek/brief`, {}), reactiebriefSchema);
}

/** `vraag` is de hoeveelste vraag het scherm toonde; is er een nieuwere, dan weigert de API. */
export function legReactieVast(
  melding: string,
  invoer: { vraag: number; dag: string; weg: Reactieweg; inhoud: string },
): Promise<Uitkomst<z.infer<typeof reactieVastgelegdSchema>>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/reactie`, invoer), reactieVastgelegdSchema);
}

/** De inwoner stemde schriftelijk in met uitstel: de beslistermijn staat op die dagen stil (R-089). */
export function legUitstelVast(
  melding: string,
  invoer: { ingestemdOp: string; weg: Uitstelweg; eersteDag: string; laatsteDag: string },
): Promise<Uitkomst<z.infer<typeof uitstelVastgelegdSchema>>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/uitstel`, invoer), uitstelVastgelegdSchema);
}

/** De inwoner is om een aanvulling gevraagd (R-090; `AANVULLING_GEVRAAGD_VELDEN` in de API). */
export const aanvullingGevraagdSchema = reactieGevraagdSchema;
export const stukVastgelegdSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  ontvangenOp: z.string(),
  stand: aanvulstandSchema,
});

/** De tekst van de vraag, in beide domeinen gelijk (`AANVULTEKST_VELDEN` in de API). */
export const AANVULTEKST_DELEN = {
  dagtekening: z.string(),
  aanleiding: z.string(),
  stukken: z.array(z.string()),
  uiterlijk: z.string(),
  hoe: z.string(),
  termijn: z.string(),
  gevolg: z.string(),
};
/** De vraag om een aanvulling om af te drukken: zonder adres. */
export const aanvulbriefSchema = z.object({
  zaaknummer: z.string(),
  aan: z.string(),
  ...AANVULTEKST_DELEN,
  aanvraagdatum: z.string(),
  voorziening: voorzieningSchema,
});
export type Aanvulbrief = z.infer<typeof aanvulbriefSchema>;

export interface Aanvulvraag {
  stukken: readonly string[];
  uiterlijk: string;
}
/** Een stuk dat binnenkwam; `stuk` is zijn plek in de vraag. */
export interface Stukinvoer {
  stuk: number;
  dag: string;
  weg: Reactieweg;
}

/** De inwoner vragen om wat er ontbreekt (R-090). Dat kan één keer, en daarna staat de beslistermijn stil. */
export function vraagAanvulling(
  melding: string,
  invoer: Aanvulvraag,
): Promise<Uitkomst<z.infer<typeof aanvullingGevraagdSchema>>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/aanvulverzoek`, invoer), aanvullingGevraagdSchema);
}

/** De vraag openen om af te drukken; de API legt het openen vast. */
export function openAanvulbrief(melding: string): Promise<Uitkomst<Aanvulbrief>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/aanvulverzoek/brief`, {}), aanvulbriefSchema);
}

/** Een gevraagd stuk is er. Niet terug te draaien. */
export function legStukVast(
  melding: string,
  invoer: Stukinvoer,
): Promise<Uitkomst<z.infer<typeof stukVastgelegdSchema>>> {
  return uitkomst(post(`${vanMelding(melding)}/beschikking/aanvulling`, invoer), stukVastgelegdSchema);
}

/** Na het intrekken (R-048; `INGETROKKEN_VELDEN` in de API). */
export const ingetrokkenSchema = z.object({
  aanvraag: z.string(),
  melding: z.string(),
  ingetrokkenOp: z.string(),
  weg: intrekwegSchema,
  kanaal: kanaalSchema,
});
export type Ingetrokken = z.infer<typeof ingetrokkenSchema>;

/** De bevestiging om af te drukken (`INTREKKINGSBRIEF_VELDEN` in de API): zonder adres. */
export const intrekkingsbriefSchema = z.object({
  zaaknummer: z.string(),
  aan: z.string(),
  dagtekening: z.string(),
  aanvraagdatum: z.string(),
  voorziening: voorzieningSchema,
  ingetrokkenOp: z.string(),
  weg: intrekwegSchema,
  gevolg: z.string(),
  daarna: z.string(),
});
export type Intrekkingsbrief = z.infer<typeof intrekkingsbriefSchema>;

/** De inwoner trok de aanvraag in (`POST /api/meldingen/:id/aanvraag/intrekking`). Niet terug te draaien. */
export function trekAanvraagIn(
  melding: string,
  invoer: { dag: string; weg: Intrekweg },
): Promise<Uitkomst<Ingetrokken>> {
  return uitkomst(post(`${vanMelding(melding)}/aanvraag/intrekking`, invoer), ingetrokkenSchema);
}

/** De bevestiging openen om af te drukken; de API legt het openen vast. */
export function openIntrekkingsbrief(melding: string): Promise<Uitkomst<Intrekkingsbrief>> {
  return uitkomst(post(`${vanMelding(melding)}/aanvraag/intrekking/brief`, {}), intrekkingsbriefSchema);
}

// Alleen dag en soort voor het zaakverloop. Elke klik is een afzonderlijke raadpleging.
export const besluitmomentenSchema = z.array(
  z
    .object({
      dag: z.string(),
      soort: z.enum(['aangeboden', 'goedgekeurd', 'teruggestuurd', 'vastgesteld', 'bekendgemaakt', 'ingetrokken']),
    })
    .strict(),
);
export type Besluitmomenten = z.infer<typeof besluitmomentenSchema>;

export async function haalBesluitmomenten(id: string, peildatum?: string): Promise<Besluitmomenten> {
  const pad = metPeildatum(`/api/meldingen/${encodeURIComponent(id)}/beschikking/momenten`, peildatum);
  return json(await haal(pad), besluitmomentenSchema);
}
