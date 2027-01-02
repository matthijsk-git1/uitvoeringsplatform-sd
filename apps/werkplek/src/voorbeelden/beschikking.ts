import { type Beschikking, type BeschikkingMetAanvraag, beschikkingSchema } from '../bff/besluit';
import { kees } from './client';

// Voorbeelden van de beschikking bij een melding, zoals de BFF ze geeft (`GET /api/meldingen/:id/beschikking`, R-028).
// Alleen synthetisch, met vaste datums: de melding M-6 van 20 oktober 2026, de aanvraag van 17 november 2026. De
// componenttests en het schermenboek lezen dezelfde voorbeelden; `voorbeelden.test.ts` haalt elk door `schema`.
// Elke andere export hier is een voorbeeld.

export const schema = beschikkingSchema;

const voorziening = { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' };

/** Nog geen aanvraag: alleen de lijst met voorzieningen van de gemeente. */
export const zonderAanvraag: Beschikking = {
  zaaknummer: '2026-000006',
  cliënt: kees,
  aanvraag: null,
  voorzieningen: [{ id: 'begeleiding', naam: 'begeleiding' }, voorziening],
};

/** De gemeente heeft geen voorzieningen ingesteld. */
export const zonderVoorzieningen: Beschikking = {
  zaaknummer: '2026-000006',
  cliënt: kees,
  aanvraag: null,
  voorzieningen: [],
};

const aanvraag: BeschikkingMetAanvraag['aanvraag'] = {
  id: 'A-6',
  melding: 'M-6',
  aanvraagdatum: '2026-11-17',
  weg: 'portaal',
  voorziening,
  beslistermijn: {
    einddatum: '2026-12-01',
    uitleg:
      'De gemeente beslist uiterlijk op 1 december 2026: twee weken na de aanvraag van 17 november 2026 (Wmo 2015, art. 2.3.5 lid 2).',
    staatStil: false,
  },
};

const vast: BeschikkingMetAanvraag['vast'] = {
  sjabloonversie: '2026-12',
  aanvraagdatum: '2026-11-17',
  voorziening,
  uitkomst: null,
  wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5',
  rechtsmiddelen:
    'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
  namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager Wmo',
  mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  verslag: { versie: 1, verstrektOp: '2026-11-12T10:15:00.000Z' },
};

/** Zodra er een concept is dat toekent. */
const vastBijToekenning = { ...vast, uitkomst: 'toekenning in natura' };

const volledig = {
  uitkomst: 'toekenning' as const,
  afwijzing: null,
  motivering:
    'Synthetisch: uit het onderzoek blijkt dat u het huis niet zelf kunt schoonhouden en dat uw netwerk dat niet kan overnemen.\nDaarom krijgt u hulp bij het huishouden.',
  ingangsdatum: '2026-12-07',
  einddatum: '2027-12-06',
  omvang: { volume: 3, eenheid: 'uur', frequentie: 'per week' },
  redenNietViaBerichtenverkeer: null,
};

/** Een aanvraag via het portaal, nog geen concept. */
export const zonderConcept: BeschikkingMetAanvraag = {
  zaaknummer: '2026-000006',
  cliënt: kees,
  aanvraag,
  toets: 'altijd',
  stand: null,
  vervallenDoor: null,
  aanbod: {
    aanbieder: 'aanbieder-vlietdorp',
    naam: 'Aanbieder Vlietdorp (synthetisch)',
    categorie: '01',
    code: 'VH01',
  },
  laatsteDag: null,
  eersteDag: null,
  vast,
  concept: null,
  kanaal: 'portaal',
  vastgesteld: null,
  intrekking: null,
  teruggestuurd: null,
  afwijzingsgronden: [
    { grond: 'eigen mogelijkheden', artikel: 'art. 2.3.5 lid 3', kan: true },
    { grond: 'andere wet', artikel: 'art. 2.3.5 lid 6', kan: true },
    { grond: 'andere gemeente', artikel: 'art. 2.3.5 lid 1 onder a', kan: true },
    { grond: 'werkt niet mee', artikel: 'art. 2.3.8 lid 3', kan: true },
  ],
  reactieverzoeken: [],
  eerstReageren: null,
  aanvulling: null,
  uitstel: [],
};

/** Een aanvraag die de consulent registreerde: per post binnengekomen. */
export const aanvraagPerPost: BeschikkingMetAanvraag = { ...zonderConcept, aanvraag: { ...aanvraag, weg: 'post' } };

/** Een concept waarin de einddatum en de omvang nog ontbreken. */
export const conceptOnvolledig: BeschikkingMetAanvraag = {
  ...zonderConcept,
  stand: 'concept',
  vast: vastBijToekenning,
  concept: {
    versie: 1,
    uitkomst: 'toekenning',
    afwijzing: null,
    motivering: volledig.motivering,
    ingangsdatum: volledig.ingangsdatum,
    einddatum: null,
    omvang: { volume: null, eenheid: null, frequentie: null },
    redenNietViaBerichtenverkeer: null,
    opgeslagenOp: '2026-11-18T09:30:00.000Z',
    ontbreekt: ['einddatum', 'omvang'],
  },
};

/** Een volledig concept, nog niet aangeboden. */
export const conceptVolledig: BeschikkingMetAanvraag = {
  ...zonderConcept,
  stand: 'concept',
  vast: vastBijToekenning,
  concept: { versie: 2, ...volledig, opgeslagenOp: '2026-11-18T10:05:00.000Z', ontbreekt: [] },
};

export const wachtOpToets: BeschikkingMetAanvraag = { ...conceptVolledig, stand: 'wacht op toets' };

/** De toetser stuurde terug, met een reden. */
export const teruggestuurd: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'teruggestuurd',
  teruggestuurd: {
    reden: 'Synthetisch: de motivering noemt niet waarom drie uur per week genoeg is.',
    op: '2026-11-19T14:20:00.000Z',
  },
};

export const wachtOpVaststellen: BeschikkingMetAanvraag = { ...conceptVolledig, stand: 'wacht op vaststellen' };

/** Na het aanbieden is versie 2 van het verslag verstrekt: de aanbieding en de goedkeuring gelden niet meer (R-028). */
export const aanbiedingVervallen: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'aanbieding vervallen',
  vervallenDoor: 'verslag veranderd',
  vast: { ...vastBijToekenning, verslag: { versie: 2, verstrektOp: '2026-11-20T08:40:00.000Z' } },
};

/** Na het aanbieden wijzigde de gemeente wie er ondertekent: ook dan gelden de aanbieding en de goedkeuring niet meer (R-028). */
export const vervallenDoorInrichting: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'aanbieding vervallen',
  vervallenDoor: 'inrichting veranderd',
};

/** Na het aanbieden koos de gemeente een andere aanbieder voor de voorziening (R-028). */
export const vervallenDoorAanbod: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'aanbieding vervallen',
  vervallenDoor: 'aanbod veranderd',
  aanbod: { aanbieder: 'zorg-aan-de-vliet', naam: 'Zorg aan de Vliet (synthetisch)', categorie: '01', code: 'VH01' },
};

/** De gemeente koppelde nog geen product en aanbieder aan de voorziening: vaststellen kan dan niet (R-031). */
export const zonderAanbod: BeschikkingMetAanvraag = { ...conceptVolledig, aanbod: null };

/** Na het aanbieden legde de gemeente een laatste dag vast voor het product, vóór de ingangsdatum (R-028, AUD-071). */
export const vervallenDoorProduct: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'aanbieding vervallen',
  vervallenDoor: 'product beëindigd',
  laatsteDag: '2026-11-30',
};

/** Het product van de voorziening gaat pas in na de ingangsdatum van het concept (R-028, R-075 van wmo-melding). */
export const productNogNietIngegaan: BeschikkingMetAanvraag = { ...conceptVolledig, eersteDag: '2027-01-01' };

/** Een gemeente zonder toets vooraf: na het aanbieden wacht de beschikking meteen op vaststellen. */
export const zonderToets: BeschikkingMetAanvraag = { ...conceptVolledig, toets: 'nooit' };

/** De inwoner stemde niet in met berichten via het portaal: vastgesteld, en de brief moet nog op de post (R-030). */
export const vastgesteldTeVersturen: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'vastgesteld, nog te versturen',
  kanaal: 'post',
  vastgesteld: { dagtekening: '2026-11-24', bekendgemaaktOp: null, bezwaarTot: null },
};

export const bekendgemaakt: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'bekendgemaakt',
  vastgesteld: { dagtekening: '2026-11-24', bekendgemaaktOp: '2026-11-24', bezwaarTot: '2027-01-05' },
  // R-031: de toewijzing voor de aanbieder, met het eerste bericht onderweg. Synthetisch.
  toewijzing: {
    toewijzingsnummer: 7,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
    redenNietViaBerichtenverkeer: null,
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2026-11-24T10:00:00.000Z',
        stand: 'wacht op retour',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
    ],
  },
};

/** De database viel weg tijdens het versturen (AUD-044): het bericht staat nog klaar, en of het aankwam is niet bekend. */
export const bekendgemaaktUitkomstOnbekend: BeschikkingMetAanvraag = {
  ...bekendgemaakt,
  toewijzing: {
    toewijzingsnummer: 7,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
    redenNietViaBerichtenverkeer: null,
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2026-11-24T10:00:00.000Z',
        stand: 'te versturen',
        retourcodes: [],
        uitkomstOnbekendOp: '2026-11-24T10:01:00.000Z',
      },
    ],
  },
};

/** De aanbieder keurde het eerste bericht af; de consulent verstuurde opnieuw en dat bericht is goedgekeurd (R-033). */
export const bekendgemaaktNaAfkeur: BeschikkingMetAanvraag = {
  ...bekendgemaakt,
  toewijzing: {
    toewijzingsnummer: 7,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
    redenNietViaBerichtenverkeer: null,
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2026-11-24T10:00:00.000Z',
        stand: 'afgekeurd',
        retourcodes: ['0001'],
        uitkomstOnbekendOp: null,
      },
      {
        aanleiding: 'opnieuw versturen',
        gemaaktOp: '2026-11-26T09:30:00.000Z',
        stand: 'goedgekeurd',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
    ],
  },
};

/** Niet via het berichtenverkeer (OP003): een toewijzing met de reden, zonder bericht. */
export const bekendgemaaktNietViaBerichtenverkeer: BeschikkingMetAanvraag = {
  ...bekendgemaakt,
  toewijzing: {
    toewijzingsnummer: 8,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
    redenNietViaBerichtenverkeer: 'Synthetische reden: de opdracht is telefonisch afgestemd.',
    berichten: [],
  },
};

/** De functie en het mandaatbesluit zijn voor de gemeente niet ingesteld: vaststellen kan dan niet (R-030). */
export const zonderMandaat: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  vast: { ...vastBijToekenning, namens: null, mandaatbesluit: null },
};

/** Een aanvraag buiten de feestdagentabel (#505): de uiterste beslisdatum is onbekend, met de reden. */
export const zonderEinddatum: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  aanvraag: {
    ...aanvraag,
    aanvraagdatum: '2010-06-01',
    beslistermijn: {
      einddatum: null,
      uitleg: 'De einddatum is nog niet te bepalen: de feestdagentabel dekt 2010 niet volledig.',
      staatStil: false,
    },
  },
  vast: { ...vastBijToekenning, aanvraagdatum: '2010-06-01' },
};

/** Per post bekendgemaakt: op 25 november op de post, een dag na het vaststellen. */
export const perPostVerstuurd: BeschikkingMetAanvraag = {
  ...bekendgemaakt,
  kanaal: 'post',
  vastgesteld: { dagtekening: '2026-11-24', bekendgemaaktOp: '2026-11-25', bezwaarTot: '2027-01-06' },
  // De toewijzing ontstaat pas bij het vastleggen van de verzending (R-031).
  toewijzing: {
    toewijzingsnummer: 7,
    aanbieder: 'Aanbieder Vlietdorp (synthetisch)',
    redenNietViaBerichtenverkeer: null,
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2026-11-25T10:00:00.000Z',
        stand: 'wacht op retour',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
    ],
  },
};

/** De inwoner trok de aanvraag in terwijl er een concept lag; de bevestiging ging als bericht naar Mijn Wmo (R-048). */
export const ingetrokken: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  stand: 'ingetrokken',
  intrekking: { ingetrokkenOp: '2026-11-20', weg: 'telefoon' },
};

/** De zaak is gesloten terwijl er een concept lag (R-092): er komt geen besluit, tenzij de zaak weer opengaat. */
export const geslotenAanvraag: BeschikkingMetAanvraag = { ...conceptVolledig, stand: 'gesloten' };

/** De aanvraag is doorgestuurd naar wie erover gaat (R-091). */
export const doorgestuurdeAanvraag: BeschikkingMetAanvraag = { ...conceptVolledig, stand: 'doorgestuurd' };

/** Ingetrokken zonder instemming met het portaal, nog zonder concept: de consulent drukt de bevestiging af (R-048). */
export const ingetrokkenPerPost: BeschikkingMetAanvraag = { ...ingetrokken, concept: null, kanaal: 'post' };

const { concept: opgeslagen } = conceptVolledig;
if (opgeslagen === null) throw new Error('Het voorbeeld conceptVolledig heeft geen concept');

/** Een afwijzing (R-088) die steunt op gegevens die niet afwijken: aanbieden kan meteen. Zonder aanbieder en product. */
export const afwijzing: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  aanbod: null,
  vast: {
    ...vast,
    sjabloonversie: 'afwijzing 2026-12',
    uitkomst: 'afwijzing',
    wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5 lid 3 en art. 2.3.8 lid 3',
  },
  concept: {
    ...opgeslagen,
    uitkomst: 'afwijzing',
    afwijzing: {
      gronden: ['eigen mogelijkheden', 'werkt niet mee'],
      gevraagd: 'Synthetisch: een gesprek bij u thuis.',
      gevraagdOp: ['2026-10-27', '2026-11-03'],
      steuntOpAfwijkendeGegevens: false,
    },
    motivering:
      'Synthetisch: uw dochter doet het huishouden al een jaar en wil dat blijven doen. Een gesprek thuis hield u twee keer af.',
    ingangsdatum: null,
    einddatum: null,
    omvang: { volume: null, eenheid: null, frequentie: null },
  },
};

const { concept: afgewezen } = afwijzing;
if (!afgewezen?.afwijzing) throw new Error('Het voorbeeld afwijzing heeft geen afwijzing');

/** De afwijzing steunt op gegevens die afwijken van wat de inwoner zelf gaf: hij mag eerst reageren (R-089). */
export const eerstLatenReageren: BeschikkingMetAanvraag = {
  ...afwijzing,
  vast: { ...afwijzing.vast, wettelijkVoorschrift: 'Wmo 2015, art. 2.3.5 lid 3' },
  concept: {
    ...afgewezen,
    afwijzing: {
      gronden: ['eigen mogelijkheden'],
      gevraagd: null,
      gevraagdOp: [],
      steuntOpAfwijkendeGegevens: true,
    },
  },
  eerstReageren: 'reactie nog niet gevraagd',
};

const reactieverzoek: BeschikkingMetAanvraag['reactieverzoeken'][number] = {
  afwijking:
    'Synthetisch: u vertelde dat u alleen woont. In het register staat dat uw dochter op hetzelfde adres woont.',
  gevraagdOp: '2026-11-19',
  uiterlijk: '2026-11-26',
  kanaal: 'portaal',
  open: true,
  reactie: null,
};

/** De inwoner is gevraagd en kan nog reageren. */
export const reactieAfwachten: BeschikkingMetAanvraag = {
  ...eerstLatenReageren,
  reactieverzoeken: [reactieverzoek],
  eerstReageren: 'reactie afwachten',
};

/** Zonder instemming met het portaal: de consulent drukt de vraag af. */
export const reactieAfwachtenPerPost: BeschikkingMetAanvraag = {
  ...reactieAfwachten,
  kanaal: 'post',
  reactieverzoeken: [{ ...reactieverzoek, kanaal: 'post' }],
};

/** De inwoner reageerde, en hij stemde in met een week uitstel. */
export const reactieVastgelegd: BeschikkingMetAanvraag = {
  ...eerstLatenReageren,
  reactieverzoeken: [
    {
      ...reactieverzoek,
      open: false,
      reactie: {
        gereageerdOp: '2026-11-23',
        weg: 'telefoon',
        inhoud: 'Synthetisch: de dochter staat er nog ingeschreven, maar woont er sinds de zomer niet meer.',
      },
    },
  ],
  eerstReageren: null,
  aanvraag: {
    ...aanvraag,
    beslistermijn: {
      einddatum: '2026-12-08',
      uitleg:
        'De gemeente beslist uiterlijk op 8 december 2026: twee weken en 7 dagen na de aanvraag van 17 november 2026. De 7 dagen tellen erbij, omdat er schriftelijk is ingestemd met uitstel (Wmo 2015, art. 2.3.5 lid 2; Algemene wet bestuursrecht, art. 4:15).',
      staatStil: false,
    },
  },
  uitstel: [{ ingestemdOp: '2026-11-23', weg: 'e-mail', eersteDag: '2026-11-24', laatsteDag: '2026-11-30' }],
};

/** Beschermd wonen: er is geen grond `andere gemeente`, en het artikel is lid 4 (R-088). */
export const afwijzingBeschermdWonen: BeschikkingMetAanvraag = {
  ...afwijzing,
  afwijzingsgronden: [
    { grond: 'eigen mogelijkheden', artikel: 'art. 2.3.5 lid 4', kan: true },
    { grond: 'andere wet', artikel: 'art. 2.3.5 lid 6', kan: true },
    { grond: 'andere gemeente', artikel: 'art. 2.3.5 lid 1 onder a', kan: false },
    { grond: 'werkt niet mee', artikel: 'art. 2.3.8 lid 3', kan: true },
  ],
};

/** Een vastgestelde en bekendgemaakte afwijzing: er is geen toewijzing. */
export const afwijzingBekendgemaakt: BeschikkingMetAanvraag = {
  ...reactieVastgelegd,
  stand: 'bekendgemaakt',
  vastgesteld: { dagtekening: '2026-11-24', bekendgemaaktOp: '2026-11-24', bezwaarTot: '2027-01-05' },
};

const gevraagd = { ontvangenOp: null, weg: null };

/** De gemeente vroeg om twee dingen en wacht nog (R-090): de beslistermijn staat stil. */
export const aanvullingAfwachten: BeschikkingMetAanvraag = {
  ...zonderConcept,
  aanvraag: {
    ...aanvraag,
    beslistermijn: {
      einddatum: null,
      uitleg:
        'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 20 november 2026. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
      staatStil: true,
    },
  },
  aanvulling: {
    stand: 'wacht',
    stukken: [
      { stuk: 1, omschrijving: 'Synthetisch: een offerte voor de traplift', ...gevraagd },
      { stuk: 2, omschrijving: 'Synthetisch: toestemming van uw verhuurder', ...gevraagd },
    ],
    gevraagdOp: '2026-11-19',
    uiterlijk: '2026-11-26',
    kanaal: 'portaal',
    nietBehandelenTotEnMet: null,
  },
};
const { aanvulling } = aanvullingAfwachten;
if (!aanvulling) throw new Error('Het voorbeeld aanvullingAfwachten heeft geen aanvulling');
const [offerte, toestemming] = aanvulling.stukken;
if (!offerte || !toestemming) throw new Error('De aanvulling heeft geen twee stukken');

/** Zonder instemming met het portaal: de consulent drukt de vraag af. */
export const aanvullingAfwachtenPerPost: BeschikkingMetAanvraag = {
  ...aanvullingAfwachten,
  kanaal: 'post',
  aanvulling: { ...aanvulling, kanaal: 'post' },
};

/** Eén van de twee is er. */
export const aanvullingDeelsOntvangen: BeschikkingMetAanvraag = {
  ...aanvullingAfwachten,
  aanvulling: { ...aanvulling, stukken: [{ ...offerte, ontvangenOp: '2026-11-23', weg: 'brief' }, toestemming] },
};

const naHetWachten = (einddatum: string, uitleg: string): BeschikkingMetAanvraag['aanvraag'] => ({
  ...aanvraag,
  beslistermijn: { einddatum, uitleg, staatStil: false },
});

/** Alles is er: de termijn loopt weer, met de dagen van het wachten erbij. */
export const aanvullingCompleet: BeschikkingMetAanvraag = {
  ...zonderConcept,
  aanvraag: naHetWachten(
    '2026-12-07',
    'De gemeente beslist uiterlijk op 7 december 2026: twee weken en 6 dagen na de aanvraag van 17 november 2026. De 6 dagen tellen erbij, omdat de gemeente zo lang op een aanvulling van de aanvraag wachtte (Wmo 2015, art. 2.3.5 lid 2; Algemene wet bestuursrecht, art. 4:15).',
  ),
  aanvulling: {
    ...aanvulling,
    stand: 'compleet',
    stukken: [
      { ...offerte, ontvangenOp: '2026-11-23', weg: 'brief' },
      { ...toestemming, ontvangenOp: '2026-11-25', weg: 'e-mail' },
    ],
  },
};

/** De laatste dag is voorbij en er ontbreekt nog iets: besluiten de aanvraag niet te behandelen kan, vier weken lang. */
export const aanvullingNietOpTijd: BeschikkingMetAanvraag = {
  ...zonderConcept,
  aanvraag: naHetWachten(
    '2026-12-08',
    'De gemeente beslist uiterlijk op 8 december 2026: twee weken en 7 dagen na de aanvraag van 17 november 2026. De 7 dagen tellen erbij, omdat de gemeente zo lang op een aanvulling van de aanvraag wachtte (Wmo 2015, art. 2.3.5 lid 2; Algemene wet bestuursrecht, art. 4:15).',
  ),
  aanvulling: {
    ...aanvulling,
    stand: 'termijn verstreken',
    stukken: [{ ...offerte, ontvangenOp: '2026-11-23', weg: 'brief' }, toestemming],
    nietBehandelenTotEnMet: '2026-12-24',
  },
};

/** Een opgeslagen concept om de aanvraag niet te behandelen: zonder aanbieder, periode en omvang. */
export const nietBehandelen: BeschikkingMetAanvraag = {
  ...aanvullingNietOpTijd,
  stand: 'concept',
  aanbod: null,
  vast: {
    ...vast,
    sjabloonversie: 'niet behandelen 2026-12',
    uitkomst: 'niet behandelen',
    wettelijkVoorschrift: 'Algemene wet bestuursrecht, art. 4:5',
  },
  concept: {
    ...afgewezen,
    uitkomst: 'niet behandelen',
    afwijzing: null,
    motivering: 'Synthetisch: zonder toestemming van de verhuurder kunnen wij niet bepalen of een traplift kan.',
  },
};

/** Na het aanbieden kwam er nog een stuk binnen: de consulent biedt het opnieuw aan. */
export const aanvullingNaHetAanbieden: BeschikkingMetAanvraag = {
  ...conceptVolledig,
  aanvraag: aanvullingCompleet.aanvraag,
  aanvulling: aanvullingCompleet.aanvulling,
  stand: 'aanbieding vervallen',
  vervallenDoor: 'aanvulling ontvangen',
};

/** Bekendgemaakt: er is geen toewijzing, en de inwoner kan opnieuw een aanvraag doen. */
export const nietBehandelenBekendgemaakt: BeschikkingMetAanvraag = {
  ...nietBehandelen,
  stand: 'bekendgemaakt',
  vastgesteld: { dagtekening: '2026-11-30', bekendgemaaktOp: '2026-11-30', bezwaarTot: '2027-01-11' },
};
