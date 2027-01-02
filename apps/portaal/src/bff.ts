import { z } from 'zod';
import { haal } from './sessie';

// Het portaal praat alleen met de eigen BFF op dezelfde origin (ADR-0018, ADR-0026). Cookies gaan
// vanzelf mee; tokens en het BSN ziet het portaal nooit. Elk antwoord wordt gevalideerd: Zod op elke grens.

/** Verplicht bij elk wijzigend verzoek; de BFF weigert anders (CSRF, ADR-0026: dezelfde header). */
const CSRF = { 'X-Werkplek': '1' };

/** Het nummer waarmee de inwoner en de gemeente een zaak noemen (R-051 van wmo-melding). Het geeft nooit toegang: links houden het ID. */
const zaaknummerSchema = z.string();

export const ikSchema = z.object({ gemeente: z.string(), rollen: z.array(z.string()) });
export const gemeentenSchema = z.array(z.object({ id: z.string(), naam: z.string() }));
const termijnSchema = z.object({ einddatum: z.string(), uitleg: z.string() });
// Bij het lezen kan een termijn onbekend zijn (ADR-0015, aanvulling 2026-12-22); een bevestiging noemt altijd een datum.
const leestermijnSchema = z.object({ einddatum: z.string().nullable(), uitleg: z.string() });
/** `staatStil`: de gemeente wacht op een aanvulling van de aanvraag, en er is dan nog geen einddatum (R-090 van wmo-aanvraag, R-094 van jeugd). */
const beslissingSchema = leestermijnSchema.extend({ staatStil: z.boolean() });
export const eigenGegevensSchema = z.object({
  voornamen: z.string(),
  achternaam: z.string(),
  geboortedatum: z.string(),
  adres: z.object({ straat: z.string(), huisnummer: z.string(), postcode: z.string(), woonplaats: z.string() }),
  herkomst: z.literal('brp'),
});
export const ingediendSchema = z.object({
  id: z.string(),
  zaaknummer: zaaknummerSchema,
  meldingsdatum: z.string(),
  bevestiging: z.object({
    onderzoek: termijnSchema,
    persoonlijkPlan: z.object({ totEnMet: z.string(), uitleg: z.string() }),
    cliëntondersteuning: z.object({ uitleg: z.string() }),
  }),
});
const eigenMeldingSchema = z.object({
  id: z.string(),
  zaaknummer: zaaknummerSchema,
  meldingsdatum: z.string(),
  status: z.string(),
  onderzoekstermijn: leestermijnSchema,
});
/** De gemeente stuurde de zaak door (R-091 van wmo-aanvraag) of sloot haar zonder besluit (R-092). De reden staat in het bericht of de brief. */
const eindeSchema = z.object({ soort: z.enum(['doorgestuurd', 'gesloten']), op: z.string() }).nullable();
export const eigenZaakSchema = eigenMeldingSchema.extend({
  hulpvraag: z.string().nullable(),
  verslagVerstrekt: z.boolean(),
  aanvragenMogelijk: z.object({
    mogelijk: z.boolean(),
    reden: z.enum(['onderzoek uitgevoerd', 'onderzoekstermijn voorbij']).nullable(),
  }),
  persoonlijkPlan: z.object({ totEnMet: z.string().nullable(), ontvangen: z.array(z.string()) }),
  /**
   * Hoe lang de gemeente de gegevens van deze zaak bewaart en op grond waarvan (R-034 van archief, ST8; AVG art. 15
   * lid 1 onder d): het criterium, zonder datum. Null zolang de zaak geen categorie heeft.
   */
  bewaartermijn: z.object({ jaren: z.number().int().positive(), grondslag: z.string() }).nullable(),
  einde: eindeSchema,
});
// De aanvraag bij "mijn zaak" (R-025, R-030): zonder aanvraag de lijst met voorzieningen om uit te kiezen en of de
// inwoner instemde met berichten via het portaal; met een aanvraag wat is aangevraagd, de uiterste beslisdatum en of
// het besluit is bekendgemaakt.
export const eigenAanvraagSchema = z.object({
  aanvraag: z
    .object({
      id: z.string(),
      aanvraagdatum: z.string(),
      voorziening: z.object({ naam: z.string() }),
      beslistermijn: beslissingSchema,
      /** Null zolang het besluit niet is bekendgemaakt. Per post is `bekendgemaaktOp` de dag van verzending (R-030). */
      besluit: z
        .object({ dagtekening: z.string(), bekendgemaaktOp: z.string(), kanaal: z.enum(['portaal', 'post']) })
        .nullable(),
      /** De inwoner trok de aanvraag in (R-048): er komt geen besluit. Het kanaal is dat van de bevestiging. */
      intrekking: z.object({ ingetrokkenOp: z.string(), kanaal: z.enum(['portaal', 'post']) }).nullable(),
    })
    .nullable(),
  voorzieningen: z.array(z.object({ id: z.string(), naam: z.string() })),
  instemmingPortaal: z.boolean(),
  /** Kan de inwoner na het aanvragen nog alsnog instemmen? Tot het besluit is vastgesteld. */
  kanNogInstemmen: z.boolean(),
  einde: eindeSchema,
});
/** De ontvangstbevestiging na het aanvragen (R-025; Awb art. 2:17). */
export const aangevraagdSchema = z.object({
  id: z.string(),
  melding: z.string(),
  bevestiging: z.object({
    aanvraagdatum: z.string(),
    ontvangenOp: z.string().nullable(),
    voorziening: z.object({ naam: z.string() }),
    beslistermijn: termijnSchema,
  }),
});
const reactieSchema = z.object({
  verslag: z.enum(['klopt', 'klopt niet']),
  oplossing: z.enum(['eens', 'niet eens', 'niet opgegeven']),
  aanvraag: z.enum(['wil aanvragen', 'ziet af', 'niet opgegeven']),
  tijdstip: z.string(),
});
const correctiestatusSchema = z.enum(['open', 'verwerkt', 'niet overgenomen']);
const correctieInHetVerslagSchema = z.object({
  id: z.string(),
  versie: z.number().int(),
  ingediendOp: z.string(),
  status: correctiestatusSchema,
  nieuweVersie: z.number().int().nullable(),
});
export const correctieSchema = z.object({
  id: z.string(),
  melding: z.string(),
  versie: z.number().int(),
  tekst: z.string(),
  ingediendOp: z.string(),
  status: correctiestatusSchema,
  uitleg: z.string().nullable(),
  nieuweVersie: z.number().int().nullable(),
});
const bevestigingSchema = z.object({
  meldingsdatum: z.string(),
  onderzoek: z.object({ einddatum: z.string(), uitleg: z.string() }),
  persoonlijkPlan: z.object({ totEnMet: z.string(), uitleg: z.string() }),
  cliëntondersteuning: z.object({ uitleg: z.string() }),
});
/** Wat in elke bevestiging van een intrekking staat (R-048 van wmo-aanvraag, R-049 van jeugd), met de zinnen uit de API. */
const intrekkingsbevestigingSchema = z.object({
  aanvraagdatum: z.string(),
  ingetrokkenOp: z.string(),
  weg: z.enum(['brief', 'e-mail', 'telefoon', 'balie']),
  gevolg: z.string(),
  daarna: z.string(),
});
/**
 * Wat in de bevestiging staat als de gemeente de zaak doorstuurt (R-091 van wmo-aanvraag, R-095 van jeugd) of sluit (R-092, R-096), met de zinnen uit
 * de API.
 */
const eindebevestigingSchema = z.object({
  reden: z.string(),
  gevolg: z.string(),
  daarna: z.string(),
});
const doorstuurbevestigingSchema = eindebevestigingSchema.extend({ naar: z.string(), doorgestuurdOp: z.string() });
const sluitbevestigingSchema = eindebevestigingSchema.extend({ geslotenOp: z.string() });
const overEenWmozaak = { betreft: z.enum(['melding', 'aanvraag']), ontvangenOp: z.string() };
/** Wat in elk besluit staat, bij de Wmo en bij Jeugd. */
const besluitdelenSchema = z.object({
  dagtekening: z.string(),
  aanvraagdatum: z.string(),
  besluit: z.string(),
  motivering: z.string(),
  wettelijkVoorschrift: z.string(),
  rechtsmiddelen: z.string(),
  bezwaarTot: z.string(),
  namens: z.string(),
  mandaatbesluit: z.string(),
});
const toekenningstekstSchema = besluitdelenSchema.extend({
  ingangsdatum: z.string(),
  einddatum: z.string(),
  omvang: z.object({ volume: z.number(), eenheid: z.string(), frequentie: z.string() }),
});
/** Een afwijzing (R-088 van wmo-aanvraag): de gronden met hun artikel, en wat de gemeente vroeg als de inwoner niet meewerkte. */
const afwijzingstekstSchema = besluitdelenSchema.extend({
  gronden: z.array(z.object({ artikel: z.string(), uitleg: z.string() })),
  gevraagd: z.string().nullable(),
});
/** De gemeente behandelt de aanvraag niet (R-090 van wmo-aanvraag, R-094 van jeugd): wat er ontbreekt, en dat een nieuwe aanvraag kan. */
const nietBehandelentekstSchema = besluitdelenSchema.extend({
  ontbreekt: z.array(z.string()),
  gevraagdOp: z.string(),
  uiterlijk: z.string(),
  nieuweAanvraag: z.string(),
});
const metVoorziening = { voorziening: z.object({ naam: z.string() }) };
/** De vraag om te reageren voordat de gemeente afwijst (R-089 van wmo-aanvraag, R-094 van jeugd; Awb 4:7), met de zinnen uit de API. */
const reactievraagSchema = z.object({
  aanvraagdatum: z.string(),
  aanleiding: z.string(),
  afwijking: z.string(),
  uiterlijk: z.string(),
  hoe: z.string(),
  gevolg: z.string(),
});
/** De vraag om wat er nog ontbreekt (R-090 van wmo-aanvraag, R-094 van jeugd; Awb 4:5 en 4:15), met de zinnen uit de API. */
const aanvulvraagSchema = z.object({
  aanvraagdatum: z.string(),
  aanleiding: z.string(),
  stukken: z.array(z.string()),
  uiterlijk: z.string(),
  hoe: z.string(),
  termijn: z.string(),
  gevolg: z.string(),
});
// Een bericht hoort bij een melding, behalve het bericht na een herstel (KG9; ADR-0031, aanvulling 2026-11-14). Een
// bericht `verslag` verwijst naar een verstrekte versie, zonder de inhoud (R-014, R-021; ADR-0031, aanvulling
// 2026-12-06); bij het openen zegt `nieuwereVersie` of het verslag intussen een latere versie heeft.
const wmoBerichtInDeLijstSchema = z.discriminatedUnion('soort', [
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('ontvangstbevestiging'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.null(),
    soort: z.literal('voorkeur opnieuw instellen'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('verslag'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('ontvangstbevestiging aanvraag'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('beschikking'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('aanvraag ingetrokken'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('reactie gevraagd'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('aanvulling gevraagd'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('doorgestuurd'),
    toegankelijkOp: z.string(),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('zaak gesloten'),
    toegankelijkOp: z.string(),
  }),
]);
const wmoBerichtSchema = z.discriminatedUnion('soort', [
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('ontvangstbevestiging'),
    toegankelijkOp: z.string(),
    inhoud: bevestigingSchema,
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.null(),
    soort: z.literal('voorkeur opnieuw instellen'),
    toegankelijkOp: z.string(),
    inhoud: z.object({ tekst: z.string() }),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('verslag'),
    toegankelijkOp: z.string(),
    inhoud: z.object({ verslag: z.string(), versie: z.number().int().positive(), verstrektOp: z.string() }),
    nieuwereVersie: z.boolean(),
  }),
  // De ontvangstbevestiging van de aanvraag (R-025; Awb 4:3a): wat is aangevraagd en wanneer de gemeente uiterlijk
  // beslist, als momentopname uit de API.
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('ontvangstbevestiging aanvraag'),
    toegankelijkOp: z.string(),
    inhoud: z.object({
      aanvraagdatum: z.string(),
      voorziening: z.object({ naam: z.string() }),
      beslistermijn: z.object({ einddatum: z.string(), uitleg: z.string() }),
    }),
  }),
  // De beschikking (R-030; Awb 3:41, 3:45 tot en met 3:47 en 10:10): de volledige tekst zoals ze is bekendgemaakt,
  // als momentopname uit de API. Zonder naam van een medewerker.
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('beschikking'),
    toegankelijkOp: z.string(),
    inhoud: z.discriminatedUnion('uitkomst', [
      toekenningstekstSchema.extend({ uitkomst: z.literal('toekenning in natura'), ...metVoorziening }),
      afwijzingstekstSchema.extend({ uitkomst: z.literal('afwijzing'), ...metVoorziening }),
      nietBehandelentekstSchema.extend({ uitkomst: z.literal('niet behandelen'), ...metVoorziening }),
    ]),
  }),
  // De bevestiging dat de aanvraag is ingetrokken (R-048), met de zinnen uit de API.
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('aanvraag ingetrokken'),
    toegankelijkOp: z.string(),
    inhoud: intrekkingsbevestigingSchema.extend(metVoorziening),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('reactie gevraagd'),
    toegankelijkOp: z.string(),
    inhoud: reactievraagSchema.extend(metVoorziening),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('aanvulling gevraagd'),
    toegankelijkOp: z.string(),
    inhoud: aanvulvraagSchema.extend(metVoorziening),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('doorgestuurd'),
    toegankelijkOp: z.string(),
    inhoud: doorstuurbevestigingSchema.extend(overEenWmozaak),
  }),
  z.object({
    domein: z.literal('wmo'),
    id: z.string(),
    melding: z.string(),
    soort: z.literal('zaak gesloten'),
    toegankelijkOp: z.string(),
    inhoud: sluitbevestigingSchema.extend(overEenWmozaak),
  }),
]);
const voorkeurSchema = z.object({ adres: z.string().nullable(), wilKennisgeving: z.boolean() });
/** Zoals de API hem geeft: met `opnieuwInstellen` na een herstel (KG9). */
export const voorkeurVanDeApiSchema = voorkeurSchema.extend({ opnieuwInstellen: z.boolean() });
/** Wat elk gedeeld document heeft, bij een melding en bij een aanvraag voor jeugdhulp. */
const gedeeldDocumentSchema = z.object({
  id: z.string(),
  mediatype: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
  grootte: z.number().int(),
  gedeeldOp: z.string(),
});
const eigenDocumentSchema = gedeeldDocumentSchema.extend({
  soort: z.enum(['medisch advies', 'offerte', 'persoonlijk plan', 'overig']),
  onderwerp: z.string(),
});
export const eigenVerslagSchema = z.object({
  melding: z.string(),
  verslag: z.string(),
  versie: z.number().int(),
  verstrektOp: z.string(),
  onderwerpen: z.array(
    z.object({
      letter: z.string(),
      wettekst: z.string(),
      stand: z.enum(['ingevuld', 'niet van toepassing', 'leeg']),
      inhoud: z.string().nullable(),
      nietVanToepassingReden: z.string().nullable(),
      herkomst: z.string().nullable(),
    }),
  ),
  reactie: reactieSchema.nullable(),
  correctieverzoeken: z.array(correctieInHetVerslagSchema),
});

// De schema's van de antwoorden van de BFF; de voorbeelden (`./voorbeelden/`) gaan er ook door.
// Wie zag mijn gegevens (R-024, ADR-0036): per dag samengevat, zonder naam, ID, team of tijdstip. De rol en "wat" zijn
// gesloten lijsten; een onbekende waarde is een fout, geen lege regel.
const raadplegingSchema = z.object({
  datum: z.string(),
  rol: z.enum([
    'consulent',
    'teamleider',
    'toetser',
    'besluitvormer',
    // Bijzondere bijstand (R-072 van inkomen).
    'inkomensconsulent',
    'inkomensteamleider',
    'inkomensbesluitvormer',
    'uitkeringsadministrateur',
    // Jeugdhulp (R-041 van jeugd).
    'jeugdconsulent',
    'jeugdteamleider',
    'jeugdbesluitvormer',
    'automatisch',
    'beheer',
    'melder namens',
    'overig',
  ]),
  wat: z.enum(['bekeken', 'vastgelegd', 'verstrekt']),
  /** Alleen bij `verstrekt`: de naam van de aanbieder die de gegevens kreeg (R-031). */
  aanbieder: z.string().optional(),
  doel: z.string(),
  aantal: z.number().int().positive(),
  meldingsdatum: z.string().nullable(),
  /** Alleen bij bijzondere bijstand: de datum van de aanvraag. */
  bijstandsaanvraagdatum: z.string().optional(),
  /** Alleen bij jeugdhulp: de datum van de aanvraag en de voornaam van het kind (V-J26). */
  jeugdaanvraagdatum: z.string().optional(),
  voornaam: z.string().optional(),
});
export const raadplegingenSchema = z.array(raadplegingSchema);
export const eigenMeldingenSchema = z.array(eigenMeldingSchema);
export const eigenDocumentenSchema = z.array(eigenDocumentSchema);
export const reactieOpgeslagenSchema = z.object({ reactie: reactieSchema });
export const correctieGevraagdSchema = z.object({
  correctieverzoek: z.string(),
  versie: z.number().int(),
  ingediendOp: z.string(),
  status: z.literal('open'),
});
// Jeugd (R-037 tot en met R-039; ADR-0042, ADR-0043). Een kind heeft hier alleen een sleutel, een voornaam en een
// leeftijd: het portaal krijgt nooit een BSN, en geen reden waarom een kind niet in de lijst staat.
export const kinderenSchema = z.array(
  z.object({ sleutel: z.string(), voornaam: z.string(), leeftijd: z.number().int() }),
);
const uitlegSchema = z.object({ uitleg: z.string() });
const eigenJeugdaanvraagSchema = z.object({
  id: z.string(),
  zaaknummer: zaaknummerSchema,
  voornaam: z.string(),
  voorziening: z.string(),
  datumVanOntvangst: z.string(),
  beslissing: beslissingSchema,
  /**
   * Het besluit, als het is bekendgemaakt (R-043 van jeugd): de dag, en het bericht waar het in staat. Ging het per post, dan is er
   * geen bericht en staat er wanneer het is verstuurd.
   */
  besluit: z
    .object({ dagtekening: z.string(), bericht: z.string().nullable(), verzondenOp: z.string().nullable() })
    .nullable(),
  /** De ouder trok de aanvraag in (R-049 van jeugd): er komt geen besluit. Zonder bericht komt de bevestiging per brief. */
  intrekking: z.object({ ingetrokkenOp: z.string(), bericht: z.string().nullable() }).nullable(),
  /**
   * De gemeente stuurde de aanvraag door (R-095 van jeugd) of sloot de zaak zonder besluit (R-096). De reden staat in het bericht; is er geen, dan zegt
   * de API niet waarom.
   */
  einde: z
    .object({ soort: z.enum(['doorgestuurd', 'gesloten']), op: z.string(), bericht: z.string().nullable() })
    .nullable(),
});
export const eigenJeugdaanvragenSchema = z.array(eigenJeugdaanvraagSchema);
export const jeugdaanvraagSchema = eigenJeugdaanvraagSchema.extend({
  hulpvraag: z.string(),
  instemmingPortaal: z.boolean(),
  /** Kan de ouder nog alsnog instemmen? Tot het besluit is vastgesteld of de zaak zonder besluit eindigde. */
  kanNogInstemmen: z.boolean(),
  vertrouwenspersoon: uitlegSchema,
  acuteNood: uitlegSchema,
});
/** Een document dat de gemeente bij een aanvraag voor jeugdhulp deelde (R-042): alleen een soort, geen omschrijving. */
const eigenJeugddocumentSchema = gedeeldDocumentSchema.extend({
  soort: z.enum(['informatie van school', 'verslag van een hulpverlener', 'stuk van de ouder', 'ander stuk']),
});
export const eigenJeugddocumentenSchema = z.array(eigenJeugddocumentSchema);
const jeugdontvangstbevestigingSchema = z.object({
  datumVanOntvangst: z.string(),
  beslissing: termijnSchema,
  vertrouwenspersoon: uitlegSchema,
  acuteNood: uitlegSchema,
});
export const jeugdhulpAangevraagdSchema = z.object({
  id: z.string(),
  zaaknummer: zaaknummerSchema,
  ontvangstbevestiging: jeugdontvangstbevestigingSchema,
});
// De berichten over een aanvraag voor jeugdhulp (R-037, R-043 en R-049 van jeugd; ADR-0031, aanvulling 2026-12-22). Ze staan in
// dezelfde lijst; `domein` zegt welk domein ze stuurde. De API laat een bericht weg zodra deze ouder niet meer voor het kind mag handelen.
const jeugdberichtBasis = {
  domein: z.literal('jeugd'),
  id: z.string(),
  aanvraag: z.string(),
  toegankelijkOp: z.string(),
};
const jeugdberichtInDeLijstSchema = z.object({
  ...jeugdberichtBasis,
  soort: z.enum([
    'ontvangstbevestiging',
    'besluit',
    'aanvraag ingetrokken',
    'reactie gevraagd',
    'aanvulling gevraagd',
    'doorgestuurd',
    'zaak gesloten',
  ]),
});
const overEenKind = { voorziening: z.string(), kind: z.string() };
const overEenJeugdaanvraag = { aanvraagdatum: z.string(), ...overEenKind };
const jeugdberichtSchema = z.discriminatedUnion('soort', [
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('ontvangstbevestiging'),
    inhoud: jeugdontvangstbevestigingSchema,
  }),
  // Het besluit zoals het is bekendgemaakt (R-043; Awb 3:41, 3:45 tot en met 3:47 en 10:10). Zonder naam van een medewerker.
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('besluit'),
    // Een toekenning noemt haar uitkomst niet, ook niet in de besluiten van vóór R-093.
    inhoud: z.union([
      afwijzingstekstSchema.extend({ uitkomst: z.literal('afwijzing'), ...overEenKind }),
      nietBehandelentekstSchema.extend({ uitkomst: z.literal('niet behandelen'), ...overEenKind }),
      toekenningstekstSchema.extend({ uitkomst: z.undefined().optional(), ...overEenKind, aanbieder: z.string() }),
    ]),
  }),
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('aanvraag ingetrokken'),
    inhoud: intrekkingsbevestigingSchema.extend(overEenKind),
  }),
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('reactie gevraagd'),
    inhoud: reactievraagSchema.extend(overEenKind),
  }),
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('aanvulling gevraagd'),
    inhoud: aanvulvraagSchema.extend(overEenKind),
  }),
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('doorgestuurd'),
    inhoud: doorstuurbevestigingSchema.extend(overEenJeugdaanvraag),
  }),
  z.object({
    ...jeugdberichtBasis,
    soort: z.literal('zaak gesloten'),
    inhoud: sluitbevestigingSchema.extend(overEenJeugdaanvraag),
  }),
]);
// Bijzondere bijstand (R-060 tot en met R-062 van inkomen; ADR-0047, ADR-0050). Alle bedragen in centen. Past iemand niet in de route, dan
// staat er alleen dat een medewerker de aanvraag behandelt; de reden krijgt het portaal niet.
export const LEEFVORMEN = ['alleen', 'met partner', 'met kind', 'met anderen'] as const;
const centenSchema = z.number().int().nonnegative();
/** Wat het formulier toont; null als aanvragen in deze gemeente nu niet kan. */
export const bijstandsformulierSchema = z.object({
  formulier: z.object({ inkomensmaand: z.string(), vermogensgrens: centenSchema }).nullable(),
});
const bijstandsbevestigingSchema = z.object({
  datumVanOntvangst: z.string(),
  beslissing: termijnSchema,
  behandeling: uitlegSchema.nullable(),
});
export const bijstandAangevraagdSchema = z.object({
  id: z.string(),
  zaaknummer: zaaknummerSchema,
  ontvangstbevestiging: bijstandsbevestigingSchema,
});
const eigenBijstandsaanvraagSchema = bijstandsbevestigingSchema.extend({
  id: z.string(),
  zaaknummer: zaaknummerSchema,
  /** `staatStil`: de gemeente wacht op stukken, en de einddatum is dan nog niet bekend (R-061). */
  beslissing: termijnSchema.extend({ staatStil: z.boolean() }),
  /** De dag waarop het laatste besluit is bekendgemaakt (R-068); null zolang dat er niet is. */
  beslotenOp: z.string().nullable(),
});
export const eigenBijstandsaanvragenSchema = z.array(eigenBijstandsaanvraagSchema);
const bijstandsdocumentsoortSchema = z.enum([
  'besluit van de Raad',
  'bewijs van inkomen',
  'nota van de advocaat',
  'opgave woonsituatie',
  'opgave vermogen',
  'opgave rekeningnummer',
  'toestemming partner',
  'aanvraag op papier',
  'bewijs van teruggave',
]);
/** Een document dat de inwoner toevoegde, zonder de inhoud. */
export const bijstandsdocumentSchema = z.object({
  id: z.string(),
  soort: bijstandsdocumentsoortSchema,
  toegevoegdOp: z.string(),
});
/** Een bekendgemaakt besluit (R-068): de tekst uit de API, met de berekening in stappen. */
export const bijstandsbesluittekstSchema = z.object({
  volgnummer: z.number().int().positive(),
  kenmerk: z.string(),
  dagtekening: z.string(),
  besluit: z.string(),
  motivering: z.string(),
  /** Waarom de gemeente van haar eigen regels afwijkt, of null. */
  afwijking: z.string().nullable(),
  berekening: z.array(z.object({ stap: z.string(), uitkomst: z.string() })),
  uitleg: z.array(z.string()),
  wettelijkVoorschrift: z.string(),
  rechtsmiddelen: z.string(),
  bezwaarTot: z.string(),
  namens: z.string(),
  mandaatbesluit: z.string(),
});
export const bijstandsaanvraagSchema = eigenBijstandsaanvraagSchema.extend({
  /** Hoe de aanvraag binnenkwam. Op papier is hieronder null wat er niet in de brief stond (R-097). */
  weg: z.enum(['portaal', 'post', 'balie']),
  leefvorm: z.enum(LEEFVORMEN).nullable(),
  inkomensmaand: z.string().nullable(),
  maandinkomen: centenSchema.nullable(),
  getoondeGrens: centenSchema.nullable(),
  /** Null als het niet boven de getoonde grens ligt, of als de grens null is. */
  vermogen: centenSchema.nullable(),
  /** Null zolang de gemeente het niet weet. */
  rekeningnummer: z.string().nullable(),
  instemmingPortaal: z.boolean(),
  /** Kan de inwoner nog alsnog instemmen? Tot het besluit is vastgesteld. */
  kanNogInstemmen: z.boolean(),
  documenten: z.array(bijstandsdocumentSchema),
  /** Waar de gemeente om vroeg (R-063); null als ze nergens om vroeg. */
  aanvulling: z
    .object({
      uiterlijk: z.string(),
      stukken: z.array(
        z.object({ soort: bijstandsdocumentsoortSchema, uitleg: z.string(), ontvangenOp: z.string().nullable() }),
      ),
    })
    .nullable(),
  /** Wat de inwoner na het besluit nog kan sturen (V-I34): leeg na een ander besluit dan een toekenning, null zolang er geen besluit is. */
  stukkenNaBesluit: z.array(z.enum(['besluit van de Raad', 'bewijs van teruggave'])).nullable(),
  /** De bekendgemaakte besluiten, op volgorde; ook als het per post kwam. */
  besluiten: z.array(
    bijstandsbesluittekstSchema.extend({
      kanaal: z.enum(['portaal', 'post']),
      bekendgemaaktOp: z.string(),
      /** De dagen van verzending die niet klopten, oudste eerst (V-I33). */
      eerder: z.array(z.object({ bekendgemaaktOp: z.string(), bezwaarTot: z.string(), verbeterdOp: z.string() })),
    }),
  ),
});
const bijstandsberichtBasis = {
  domein: z.literal('inkomen'),
  id: z.string(),
  aanvraag: z.string(),
  toegankelijkOp: z.string(),
};
const bijstandsberichtInDeLijstSchema = z.object({
  ...bijstandsberichtBasis,
  soort: z.enum(['ontvangstbevestiging', 'aanvulling gevraagd', 'besluit']),
});
const bijstandsberichtSchema = z.discriminatedUnion('soort', [
  z.object({
    ...bijstandsberichtBasis,
    soort: z.literal('ontvangstbevestiging'),
    inhoud: bijstandsbevestigingSchema,
  }),
  z.object({
    ...bijstandsberichtBasis,
    soort: z.literal('aanvulling gevraagd'),
    inhoud: z.object({
      gevraagdOp: z.string(),
      uiterlijk: z.string(),
      stukken: z.array(z.object({ soort: bijstandsdocumentsoortSchema, uitleg: z.string() })),
      uitleg: z.array(z.string()),
    }),
  }),
  z.object({ ...bijstandsberichtBasis, soort: z.literal('besluit'), inhoud: bijstandsbesluittekstSchema }),
]);
const berichtInDeLijstSchema = z.union([
  wmoBerichtInDeLijstSchema,
  jeugdberichtInDeLijstSchema,
  bijstandsberichtInDeLijstSchema,
]);
export const berichtSchema = z.union([wmoBerichtSchema, jeugdberichtSchema, bijstandsberichtSchema]);
export const berichtenSchema = z.array(berichtInDeLijstSchema);
export const planOntvangenSchema = z.object({ ontvangenOp: z.string() });

export type Ik = z.infer<typeof ikSchema>;
export type Gemeente = z.infer<typeof gemeentenSchema>[number];
export type EigenGegevens = z.infer<typeof eigenGegevensSchema>;
export type Ingediend = z.infer<typeof ingediendSchema>;
export type EigenMelding = z.infer<typeof eigenMeldingSchema>;
export type EigenZaak = z.infer<typeof eigenZaakSchema>;
export type EigenAanvraag = z.infer<typeof eigenAanvraagSchema>;
export type Aangevraagd = z.infer<typeof aangevraagdSchema>;
export type EigenVerslag = z.infer<typeof eigenVerslagSchema>;
export type Reactie = z.infer<typeof reactieSchema>;
export type CorrectieInHetVerslag = z.infer<typeof correctieInHetVerslagSchema>;
export type Correctie = z.infer<typeof correctieSchema>;
export type GedeeldDocument = z.infer<typeof gedeeldDocumentSchema>;
export type EigenJeugddocument = z.infer<typeof eigenJeugddocumentSchema>;
export type EigenDocument = z.infer<typeof eigenDocumentSchema>;
export type BerichtInDeLijst = z.infer<typeof berichtInDeLijstSchema>;
export type Bericht = z.infer<typeof berichtSchema>;
export type Reactievraag = z.infer<typeof reactievraagSchema>;
export type Aanvulvraag = z.infer<typeof aanvulvraagSchema>;
/** Wat er in de bevestiging van een einde zonder besluit staat, zonder waar het over gaat. */
export type Einde = z.infer<typeof doorstuurbevestigingSchema> | z.infer<typeof sluitbevestigingSchema>;
export type WmoBericht = z.infer<typeof wmoBerichtSchema>;
export type Jeugdbericht = z.infer<typeof jeugdberichtSchema>;
export type Besluittekst =
  | z.infer<typeof toekenningstekstSchema>
  | z.infer<typeof afwijzingstekstSchema>
  | z.infer<typeof nietBehandelentekstSchema>;
export type Intrekkingsbevestiging = z.infer<typeof intrekkingsbevestigingSchema>;
export type Kennisgevingvoorkeur = z.infer<typeof voorkeurSchema>;
export type VoorkeurVanDeApi = z.infer<typeof voorkeurVanDeApiSchema>;
export type Raadpleging = z.infer<typeof raadplegingSchema>;

export type Kind = z.infer<typeof kinderenSchema>[number];
export type EigenJeugdaanvraag = z.infer<typeof eigenJeugdaanvraagSchema>;
export type Jeugdaanvraag = z.infer<typeof jeugdaanvraagSchema>;
export type JeugdhulpAangevraagd = z.infer<typeof jeugdhulpAangevraagdSchema>;
export type Leefvorm = (typeof LEEFVORMEN)[number];
export type Bijstandsformulier = NonNullable<z.infer<typeof bijstandsformulierSchema>['formulier']>;
export type BijstandAangevraagd = z.infer<typeof bijstandAangevraagdSchema>;
export type EigenBijstandsaanvraag = z.infer<typeof eigenBijstandsaanvraagSchema>;
export type Bijstandsaanvraag = z.infer<typeof bijstandsaanvraagSchema>;
export type Bijstandsbesluittekst = z.infer<typeof bijstandsbesluittekstSchema>;
export type Bijstandsdocument = z.infer<typeof bijstandsdocumentSchema>;
export type Bijstandsbericht = z.infer<typeof bijstandsberichtSchema>;

export class BffFout extends Error {
  /**
   * Bij een 503 omdat de melding even bezet is (ADR-0033, aanvulling 2026-11-14): na hoeveel seconden het opnieuw kan,
   * uit `Retry-After`; null als die ontbreekt.
   */
  readonly opnieuwNa: number | null;

  constructor(
    readonly status: number,
    opnieuwNa: number | null = null,
    /** De vaste reden bij een 409 of 422, zoals `verslag veranderd`; null als die ontbreekt. */
    readonly reden: string | null = null,
  ) {
    super(`BFF antwoordde ${status}`);
    this.name = 'BffFout';
    this.opnieuwNa = opnieuwNa;
  }
}

function opnieuwNa(antwoord: Response): number | null {
  const waarde = Number.parseInt(antwoord.headers.get('retry-after') ?? '', 10);
  return Number.isFinite(waarde) && waarde >= 0 ? waarde : null;
}

/**
 * De tekst bij een 503: even bezet, en er is niets opgeslagen (ADR-0033, aanvulling 2026-11-14; besluit Matthijs
 * 2026-12-04: zoals de werkplek). `wat` is wat niet gelukt is, bijvoorbeeld "Uw reactie is niet opgeslagen". `wie` is
 * wat bezet is: de melding, of bij melden, waar er nog geen melding is, het portaal. Geeft null als de fout geen 503 is.
 */
export function bezetTekst(fout: unknown, wat: string, wie = 'Uw melding'): string | null {
  if (!(fout instanceof BffFout) || fout.status !== 503) return null;
  const over = fout.opnieuwNa;
  const wanneer = over === null ? 'zo' : `over ${over} ${over === 1 ? 'seconde' : 'seconden'}`;
  return `${wie} is even bezet. ${wat}; probeer het ${wanneer} opnieuw.`;
}

async function alsBffFout(antwoord: Response): Promise<BffFout> {
  if (antwoord.status === 503) return new BffFout(503, opnieuwNa(antwoord));
  if (antwoord.status !== 409 && antwoord.status !== 422) return new BffFout(antwoord.status);
  const lichaam = z.object({ reden: z.string() }).safeParse(await antwoord.json().catch(() => null));
  return new BffFout(antwoord.status, null, lichaam.success ? lichaam.data.reden : null);
}

async function json<T>(antwoord: Response, schema: z.ZodType<T>): Promise<T> {
  if (!antwoord.ok) throw await alsBffFout(antwoord);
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
  const antwoord = await haal('/api/portaal/mijn-gegevens');
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenGegevensSchema);
}

/**
 * Een melding voor zichzelf (keuze 2 van het plan: namens een ander nog niet in de schermen). `instemmingPortaal` alleen als de
 * inwoner het vakje aanvinkte (Awb art. 2:8). `inzending` is bij elke poging dezelfde (ADR-0046); 409 als er met die sleutel al
 * iets anders is ontvangen.
 */
export async function meld(
  hulpvraag: string,
  instemmingPortaal: boolean,
  inzending: string,
  /** Alleen samen met `instemmingPortaal`; 422 met een reden als het geen geldig adres is (R-021). */
  emailadres?: string,
): Promise<Ingediend> {
  const antwoord = await haal('/api/portaal/meldingen', {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ hulpvraag, melding: { voor: 'zichzelf', inzending, emailadres }, instemmingPortaal }),
  });
  return json(antwoord, ingediendSchema);
}

export async function haalEigenMeldingen(): Promise<EigenMelding[]> {
  return json(await haal('/api/portaal/meldingen'), eigenMeldingenSchema);
}

/** Eén eigen melding; undefined als die niet bestaat of niet van jou is (404). */
export async function haalEigenZaak(id: string): Promise<EigenZaak | undefined> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenZaakSchema);
}

/** De aanvraag bij een eigen melding (R-025); undefined als de melding niet bestaat of niet van jou is (404). */
export async function haalEigenAanvraag(id: string): Promise<EigenAanvraag | undefined> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/aanvraag`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenAanvraagSchema);
}

/** Een aanvraag doen voor één voorziening uit de lijst van de gemeente (R-025). */
export async function vraagAan(id: string, voorziening: string, instemmingPortaal = false): Promise<Aangevraagd> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/aanvraag`, {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    // Alleen als de inwoner het vakje aankruiste: alsnog instemmen met berichten via het portaal (Awb art. 2:8).
    body: JSON.stringify(instemmingPortaal ? { voorziening, instemmingPortaal: true } : { voorziening }),
  });
  return json(antwoord, aangevraagdSchema);
}

/** Later alsnog instemmen met berichten via het portaal (Awb art. 2:8); 204, of een `BffFout` met bij 409 de reden. */
async function stemIn(aanvraag: string): Promise<void> {
  const antwoord = await haal(`${aanvraag}/instemming`, { method: 'POST', headers: CSRF });
  if (!antwoord.ok) throw await alsBffFout(antwoord);
}

/** Voor alle berichten van de Wmo, bij de aanvraag van een eigen melding (R-025). */
export const stemInVoorWmo = (melding: string): Promise<void> =>
  stemIn(`/api/portaal/meldingen/${encodeURIComponent(melding)}/aanvraag`);

/** Voor de berichten over deze ene aanvraag jeugdhulp (R-037). */
export const stemInVoorJeugd = (aanvraag: string): Promise<void> =>
  stemIn(`/api/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}`);

/** Hetzelfde bij een aanvraag voor bijzondere bijstand (R-060 van inkomen). */
export const stemInVoorBijstand = (aanvraag: string): Promise<void> =>
  stemIn(`/api/portaal/inkomen/aanvragen/${encodeURIComponent(aanvraag)}`);

/** Het verslag van een eigen melding; undefined als er nog geen verstrekt verslag is of het niet van jou is (404). */
export async function haalEigenVerslag(id: string): Promise<EigenVerslag | undefined> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/verslag`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenVerslagSchema);
}

/** Is er een nieuwere versie van het verslag dan de inwoner las (GC-209)? Dan is er niets opgeslagen. */
export const isVerslagVeranderd = (fout: unknown): boolean =>
  fout instanceof BffFout && fout.reden === 'verslag veranderd';

/** Reageren op de versie die de inwoner las (R-015); alleen verslag is verplicht, de rest is anders "niet opgegeven". */
export async function reageer(
  id: string,
  versie: number,
  antwoorden: { verslag: string; oplossing?: string; aanvraag?: string },
): Promise<Reactie> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/verslag/reactie`, {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ versie, ...antwoorden }),
  });
  return (await json(antwoord, reactieOpgeslagenSchema)).reactie;
}

/**
 * Correctie vragen op de versie die de inwoner las (R-017); de tekst is verplicht. `inzending` is bij elke poging dezelfde
 * (ADR-0046); 409 als er met die sleutel al iets anders is ontvangen, of als er een nieuwere versie is.
 */
export async function vraagCorrectie(
  id: string,
  versie: number,
  tekst: string,
  inzending: string,
): Promise<CorrectieInHetVerslag> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/verslag/correcties`, {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ versie, tekst, inzending }),
  });
  const gevraagd = await json(antwoord, correctieGevraagdSchema);
  return {
    id: gevraagd.correctieverzoek,
    versie: gevraagd.versie,
    ingediendOp: gevraagd.ingediendOp,
    status: gevraagd.status,
    nieuweVersie: null,
  };
}

/** Een eigen correctieverzoek met de afhandeling; undefined als het niet bestaat of niet van jou is (404). */
export async function haalCorrectie(id: string, correctie: string): Promise<Correctie | undefined> {
  const antwoord = await haal(
    `/api/portaal/meldingen/${encodeURIComponent(id)}/verslag/correcties/${encodeURIComponent(correctie)}`,
  );
  if (antwoord.status === 404) return undefined;
  return json(antwoord, correctieSchema);
}

/** De documenten die de consulent met de inwoner deelde (R-018); undefined als de melding niet van jou is (404). */
export async function haalEigenDocumenten(id: string): Promise<EigenDocument[] | undefined> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/documenten`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenDocumentenSchema);
}

/** Een bestand als base64, in stukken: een groot bestand in één keer laat de stack overlopen. */
function alsBase64(bytes: Uint8Array): string {
  let tekens = '';
  for (let i = 0; i < bytes.length; i += 0x8000) tekens += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(tekens);
}

/**
 * Een persoonlijk plan indienen (R-020); geeft het tijdstip van ontvangst. 422 of 413 bij een verkeerd bestand. `inzending` is bij
 * elke poging dezelfde (ADR-0046); 409 als er met die sleutel al een ander bestand is ontvangen.
 */
export async function dienPlanIn(id: string, bestand: Blob, inzending: string): Promise<string> {
  const antwoord = await haal(`/api/portaal/meldingen/${encodeURIComponent(id)}/persoonlijk-plan`, {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ inhoud: alsBase64(new Uint8Array(await bestand.arrayBuffer())), inzending }),
  });
  return (await json(antwoord, planOntvangenSchema)).ontvangenOp;
}

/** De eigen berichten, nieuwste eerst (R-021, ADR-0031). */
export async function haalBerichten(): Promise<BerichtInDeLijst[]> {
  return json(await haal('/api/portaal/berichten'), berichtenSchema);
}

/** Eén eigen bericht; undefined als het niet bestaat of niet van jou is (404). */
export async function haalBericht(id: string): Promise<Bericht | undefined> {
  const antwoord = await haal(`/api/portaal/berichten/${encodeURIComponent(id)}`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, berichtSchema);
}

/** Wie zag mijn gegevens: de nieuwste dag eerst (R-024). */
export async function haalRaadplegingen(): Promise<Raadpleging[]> {
  return json(await haal('/api/portaal/raadplegingen'), raadplegingenSchema);
}

export async function haalVoorkeur(): Promise<VoorkeurVanDeApi> {
  return json(await haal('/api/portaal/kennisgeving'), voorkeurVanDeApiSchema);
}

/** De voorkeur voor een kennisgeving per e-mail (Awb art. 2:10 lid 1); 422 zonder geldig adres. */
export async function stelVoorkeurIn(voorkeur: Kennisgevingvoorkeur): Promise<VoorkeurVanDeApi> {
  const antwoord = await haal('/api/portaal/kennisgeving', {
    method: 'PUT',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ adres: voorkeur.adres, wilKennisgeving: voorkeur.wilKennisgeving }),
  });
  return json(antwoord, voorkeurVanDeApiSchema);
}

/** Waar de browser een gedeeld document ophaalt; de API stuurt het als bijlage. */
export const documentUrl = (melding: string, document: string): string =>
  `/api/portaal/meldingen/${encodeURIComponent(melding)}/documenten/${encodeURIComponent(document)}`;

/** De kinderen voor wie deze ouder nu jeugdhulp mag aanvragen (R-037); leeg als dat niet is vast te stellen. */
export async function haalKinderen(): Promise<Kind[]> {
  return json(await haal('/api/portaal/jeugd/kinderen'), kinderenSchema);
}

/** Jeugdhulp aanvragen voor een kind uit de lijst (R-037). De API toetst de bevoegdheid opnieuw; 404 als het niet mag. */
export async function vraagJeugdhulpAan(aanvraag: {
  kind: string;
  voorziening: string;
  hulpvraag: string;
  instemmingPortaal: boolean;
  /** Bij elke poging dezelfde (ADR-0046); 409 als er met die sleutel al iets anders is ontvangen. */
  inzending: string;
  /** Alleen samen met `instemmingPortaal`; 422 met een reden als het geen geldig adres is (R-021 van wmo-melding). */
  emailadres?: string | undefined;
}): Promise<JeugdhulpAangevraagd> {
  const antwoord = await haal('/api/portaal/jeugd/aanvragen', {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify(aanvraag),
  });
  return json(antwoord, jeugdhulpAangevraagdSchema);
}

/** De aanvragen die deze ouder deed, voor kinderen voor wie hij nu mag handelen (R-039). */
export async function haalEigenJeugdaanvragen(): Promise<EigenJeugdaanvraag[]> {
  return json(await haal('/api/portaal/jeugd/aanvragen'), eigenJeugdaanvragenSchema);
}

/** Eén eigen aanvraag; undefined als die niet bestaat, of als deze ouder nu niet mag meekijken (404). */
export async function haalJeugdaanvraag(id: string): Promise<Jeugdaanvraag | undefined> {
  const antwoord = await haal(`/api/portaal/jeugd/aanvragen/${encodeURIComponent(id)}`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, jeugdaanvraagSchema);
}

/** De documenten die de gemeente deelde; undefined als deze ouder nu niet mag meekijken (404). */
export async function haalJeugddocumenten(aanvraag: string): Promise<EigenJeugddocument[] | undefined> {
  const antwoord = await haal(`/api/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/documenten`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, eigenJeugddocumentenSchema);
}

/** Waar de browser zo'n document ophaalt; de API toetst elke keer opnieuw of deze ouder het mag. */
export const jeugddocumentUrl = (aanvraag: string, document: string): string =>
  `/api/portaal/jeugd/aanvragen/${encodeURIComponent(aanvraag)}/documenten/${encodeURIComponent(document)}`;

/** De maand en de vermogensgrens voor het formulier (R-060); null als aanvragen in deze gemeente nu niet kan. */
export async function haalBijstandsformulier(): Promise<Bijstandsformulier | null> {
  return (await json(await haal('/api/portaal/inkomen/formulier'), bijstandsformulierSchema)).formulier;
}

/**
 * Bijzondere bijstand aanvragen (R-060). 422 met een reden als het zo niet kan; `inzending` is bij elke poging dezelfde (ADR-0046), en 409 als er
 * met die sleutel al iets anders is ontvangen.
 */
export async function vraagBijstandAan(
  aanvraag: Pick<
    Bijstandsaanvraag,
    | 'leefvorm'
    | 'inkomensmaand'
    | 'maandinkomen'
    | 'getoondeGrens'
    | 'vermogen'
    | 'rekeningnummer'
    | 'instemmingPortaal'
  > & { inzending: string },
): Promise<BijstandAangevraagd> {
  const antwoord = await haal('/api/portaal/inkomen/aanvragen', {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify(aanvraag),
  });
  return json(antwoord, bijstandAangevraagdSchema);
}

export async function haalEigenBijstandsaanvragen(): Promise<EigenBijstandsaanvraag[]> {
  return json(await haal('/api/portaal/inkomen/aanvragen'), eigenBijstandsaanvragenSchema);
}

/** Eén eigen aanvraag; undefined als die niet bestaat of niet van jou is (404). */
export async function haalBijstandsaanvraag(id: string): Promise<Bijstandsaanvraag | undefined> {
  const antwoord = await haal(`/api/portaal/inkomen/aanvragen/${encodeURIComponent(id)}`);
  if (antwoord.status === 404) return undefined;
  return json(antwoord, bijstandsaanvraagSchema);
}

/** Een stuk toevoegen (R-060 en R-063); 422 of 413 bij een verkeerd bestand, 409 zoals bij het plan. */
export async function voegBijstandsdocumentToe(
  aanvraag: string,
  soort: Bijstandsdocument['soort'],
  bestand: Blob,
  inzending: string,
): Promise<Bijstandsdocument> {
  const antwoord = await haal(`/api/portaal/inkomen/aanvragen/${encodeURIComponent(aanvraag)}/documenten`, {
    method: 'POST',
    headers: { ...CSRF, 'content-type': 'application/json' },
    body: JSON.stringify({ soort, inhoud: alsBase64(new Uint8Array(await bestand.arrayBuffer())), inzending }),
  });
  return json(antwoord, bijstandsdocumentSchema);
}

export async function logUit(): Promise<string> {
  const antwoord = await fetch('/auth/uitloggen', { method: 'POST', headers: CSRF });
  return (await json(antwoord, z.object({ uitlogUrl: z.string() }))).uitlogUrl;
}
