import { type JeugdbesluitVoorbereiden, jeugdbesluitVoorbereidenSchema } from '../bff/jeugdbesluit';
import { jeugdzaakNaVerwijzing, jeugdzaakNaVerwijzingGetoetst, jeugdzaakNaVerwijzingTeVersturen } from './jeugdzaak';

// Het besluit zoals de jeugdconsulent het voorbereidt (`GET` en `PUT /api/jeugd/aanvragen/:id/besluit`, R-043 van jeugd). Alleen
// synthetisch: de aanbieders en de functie bestaan niet. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdbesluitVoorbereidenSchema;

/** Nog niets opgeslagen; de beoordeling en de woonplaats ontbreken ook. */
export const leegJeugdbesluit: JeugdbesluitVoorbereiden = {
  aanvraag: 'JA-1',
  zaaknummer: '2026-000041',
  datumVanOntvangst: '2027-02-08',
  beslissing: {
    einddatum: '2027-04-05',
    uitleg:
      'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    staatStil: false,
  },
  stand: 'geen concept',
  inrichtingVeranderd: false,
  aanbodVeranderd: false,
  productBeeindigd: false,
  aanvullingOntvangen: false,
  nietBehandelenVoorbij: false,
  teruggestuurd: null,
  versie: 0,
  opgeslagenOp: null,
  aanbieders: [
    { id: 'jeugdhulp-de-vlinder', naam: 'Jeugdhulp De Vlinder (synthetisch)', laatsteDag: null, eersteDag: null },
    { id: 'jeugdhulp-het-kompas', naam: 'Jeugdhulp Het Kompas (synthetisch)', laatsteDag: null, eersteDag: null },
  ],
  uitkomst: null,
  afwijzing: null,
  afwijzingsgronden: [
    { grond: 'eigen mogelijkheden', artikel: 'art. 2.3 lid 1', kan: true },
    { grond: 'andere wet', artikel: 'art. 1.2 lid 1', kan: true },
    { grond: 'andere gemeente', artikel: 'art. 2.3 lid 1', kan: true },
    { grond: 'werkt niet mee', artikel: 'art. 8.1.2 lid 3', kan: true },
  ],
  reactieverzoeken: [],
  eerstReageren: null,
  aanvulling: null,
  uitstel: [],
  aanbieder: null,
  motivering: null,
  ingangsdatum: null,
  einddatum: null,
  omvang: { volume: null, eenheid: null, frequentie: null },
  redenNietViaBerichtenverkeer: null,
  telefoonOuder: null,
  gezagsdrager: null,
  verwijzing: null,
  vast: {
    wettelijkVoorschrift: 'Jeugdwet, art. 2.3',
    rechtsmiddelen:
      'U kunt binnen zes weken na de dag waarop dit besluit is bekendgemaakt bezwaar maken bij het college van burgemeester en wethouders van Vlietdorp (Awb, art. 6:7 en 3:45).',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager sociaal domein',
    mandaatbesluit: 'Mandaatbesluit sociaal domein Vlietdorp 2026 (synthetisch)',
  },
  ontbreekt: ['aanbieder', 'ingangsdatum', 'einddatum', 'omvang', 'motivering'],
  beoordelingOntbreekt: ['betrokkenheid van het kind', 'verantwoordelijke'],
  woonplaatsHoudtTegen: 'woonplaats niet vastgelegd',
  besluit: null,
  verzondenOp: null,
};

/** Alles ingevuld en opgeslagen; aanbieden kan. */
export const conceptJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  stand: 'concept',
  versie: 2,
  opgeslagenOp: '2027-02-18T10:30:00.000Z',
  uitkomst: 'toekenning',
  aanbieder: 'jeugdhulp-de-vlinder',
  motivering: 'Het kind heeft hulp nodig bij het slapen en bij het naar school gaan. (synthetisch)',
  ingangsdatum: '2027-03-08',
  einddatum: '2027-09-05',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  ontbreekt: [],
  beoordelingOntbreekt: [],
  woonplaatsHoudtTegen: null,
};

/** Aangeboden, en daarna wijzigde de gemeente wie er ondertekent: het concept ligt weer bij de consulent (R-043). */
export const opnieuwAanTeBiedenJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  inrichtingVeranderd: true,
};

/** Aangeboden, en daarna wijzigde de gemeente de productcode van de gekozen aanbieder (R-043). */
export const andereProductcodeJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  aanbodVeranderd: true,
};

/** Aangeboden, en daarna legde de gemeente vast dat de gekozen aanbieder stopt vóór de ingangsdatum (R-043, AUD-071). */
export const gestopteAanbiederJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  productBeeindigd: true,
  aanbieders: [
    {
      id: 'jeugdhulp-de-vlinder',
      naam: 'Jeugdhulp De Vlinder (synthetisch)',
      laatsteDag: '2027-02-28',
      eersteDag: null,
    },
    { id: 'jeugdhulp-het-kompas', naam: 'Jeugdhulp Het Kompas (synthetisch)', laatsteDag: null, eersteDag: null },
  ],
};

/** De jeugdbesluitvormer stuurde het terug, met waarom (R-043, AUD-066). */
export const teruggestuurdJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  stand: 'teruggestuurd',
  teruggestuurd: {
    reden: 'Leg uit waarom twee uur per week genoeg is.\nEn waarom oma niet vaker kan helpen. (synthetisch)',
    tijdstip: '2027-02-19T08:15:00.000Z',
  },
};

/** Daarna een nieuwe versie opgeslagen, en nog niet opnieuw aangeboden: de reden staat er nog. */
export const aangepastNaTerugsturenJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...teruggestuurdJeugdbesluit,
  stand: 'concept',
  versie: 3,
  opgeslagenOp: '2027-02-19T09:00:00.000Z',
};

/** De gemeente stelde voor Jeugd nog geen functie en mandaatbesluit in: aanbieden kan dan niet (R-043). */
export const jeugdbesluitZonderOndertekening: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  vast: { ...conceptJeugdbesluit.vast, namens: null, mandaatbesluit: null },
};

export const aangebodenJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  stand: 'wacht op vaststellen',
};

/** Aangeboden, en daarna trok de ouder de aanvraag in (R-049). */
export const ingetrokkenJeugdbesluit: JeugdbesluitVoorbereiden = { ...aangebodenJeugdbesluit, stand: 'ingetrokken' };
export const geslotenJeugdbesluit: JeugdbesluitVoorbereiden = { ...aangebodenJeugdbesluit, stand: 'gesloten' };

/** Vastgesteld voor een ouder die niet instemde met het portaal: de consulent verstuurt het per post. */
export const teVersturenJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  stand: 'vastgesteld, nog te versturen',
};

export const bekendgemaaktJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  stand: 'bekendgemaakt',
  besluit: {
    sjabloonversie: '2026-12',
    dagtekening: '2027-02-22',
    aanvraagdatum: '2027-02-08',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kai Synthetisch',
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    besluit:
      'Op uw aanvraag van 8 februari 2027 kennen wij ambulante jeugdhulp toe voor Kai Synthetisch, in natura: 2 uur per week, van 8 maart 2027 tot en met 5 september 2027, door Jeugdhulp De Vlinder (synthetisch).',
    ingangsdatum: '2027-03-08',
    einddatum: '2027-09-05',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    motivering: 'Het kind heeft hulp nodig bij het slapen en bij het naar school gaan. (synthetisch)',
    wettelijkVoorschrift: 'Jeugdwet, art. 2.3',
    rechtsmiddelen: leegJeugdbesluit.vast.rechtsmiddelen,
    bezwaarTot: '2027-04-05',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager sociaal domein',
    mandaatbesluit: 'Mandaatbesluit sociaal domein Vlietdorp 2026 (synthetisch)',
  },
};

/** Een dag na het vaststellen op de post gedaan: de termijn voor bezwaar loopt vanaf die dag. */
export const perPostVerstuurdJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...bekendgemaaktJeugdbesluit,
  besluit: bekendgemaaktJeugdbesluit.besluit && { ...bekendgemaaktJeugdbesluit.besluit, bezwaarTot: '2027-04-06' },
  verzondenOp: '2027-02-23',
};

/** Een afwijzing (R-093) die steunt op gegevens die niet afwijken: aanbieden kan meteen. Zonder aanbieder, periode en omvang. */
export const afwijzendJeugdbesluit: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  uitkomst: 'afwijzing',
  afwijzing: {
    gronden: ['eigen mogelijkheden', 'werkt niet mee'],
    gevraagd: 'Synthetisch: een gesprek met u en Kai samen.',
    gevraagdOp: ['2027-02-10', '2027-02-15'],
    steuntOpAfwijkendeGegevens: false,
  },
  aanbieder: null,
  ingangsdatum: null,
  einddatum: null,
  omvang: { volume: null, eenheid: null, frequentie: null },
  motivering: 'Synthetisch: oma past elke middag op en school helpt met een vast ritme. Dat is genoeg.',
  vast: {
    ...leegJeugdbesluit.vast,
    wettelijkVoorschrift:
      'Jeugdwet, art. 2.3 lid 1 en art. 8.1.2 lid 3; Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5',
  },
};

/** De gemeente vulde het artikel uit haar verordening niet in: eigen mogelijkheden is geen grond (R-093). */
export const jeugdbesluitZonderVerordeningsartikel: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  afwijzingsgronden: leegJeugdbesluit.afwijzingsgronden.map((g) =>
    g.grond === 'eigen mogelijkheden' ? { ...g, kan: false } : g,
  ),
};

/** Het kind woont in deze gemeente, en de afwijzing zegt van niet (R-047, R-093). */
export const afwijzingZonderPassendeWoonplaats: JeugdbesluitVoorbereiden = {
  ...afwijzendJeugdbesluit,
  afwijzing: {
    gronden: ['andere gemeente'],
    gevraagd: null,
    gevraagdOp: [],
    steuntOpAfwijkendeGegevens: false,
  },
  woonplaatsHoudtTegen: 'grond past niet bij de woonplaats',
};

/** De afwijzing steunt op gegevens die afwijken van wat de ouder zelf gaf: hij mag eerst reageren (R-094). */
export const ouderEerstLatenReageren: JeugdbesluitVoorbereiden = {
  ...afwijzendJeugdbesluit,
  afwijzing: {
    gronden: ['eigen mogelijkheden'],
    gevraagd: null,
    gevraagdOp: [],
    steuntOpAfwijkendeGegevens: true,
  },
  eerstReageren: 'reactie nog niet gevraagd',
};

const reactieverzoek: JeugdbesluitVoorbereiden['reactieverzoeken'][number] = {
  afwijking: 'Synthetisch: u vertelde dat school niet helpt. School schrijft dat er elke dag een begeleider is.',
  gevraagdOp: '2027-02-17',
  uiterlijk: '2027-02-24',
  kanaal: 'portaal',
  open: true,
  verstuurd: true,
  reactie: null,
};

/** De ouder is gevraagd en kan nog reageren. */
export const reactieVanDeOuderAfwachten: JeugdbesluitVoorbereiden = {
  ...ouderEerstLatenReageren,
  reactieverzoeken: [reactieverzoek],
  eerstReageren: 'reactie afwachten',
};

/** Per post, en de brief is nog niet geopend: de vraag telt nog niet. */
export const vraagAanDeOuderNogNietOpDePost: JeugdbesluitVoorbereiden = {
  ...ouderEerstLatenReageren,
  reactieverzoeken: [{ ...reactieverzoek, kanaal: 'post', verstuurd: false }],
  eerstReageren: 'reactiebrief nog niet geopend',
};

/** De ouder reageerde, en stemde in met twee weken uitstel. */
export const reactieVanDeOuderVastgelegd: JeugdbesluitVoorbereiden = {
  ...ouderEerstLatenReageren,
  reactieverzoeken: [
    {
      ...reactieverzoek,
      open: false,
      reactie: {
        gereageerdOp: '2027-02-18',
        weg: 'telefoon',
        inhoud: 'Synthetisch: de begeleider is er sinds januari niet meer elke dag.',
      },
    },
  ],
  eerstReageren: null,
  beslissing: {
    einddatum: '2027-04-19',
    uitleg:
      'De gemeente beslist uiterlijk op 19 april 2027: acht weken en 14 dagen na de aanvraag van 8 februari 2027. De 14 dagen tellen erbij, omdat er schriftelijk is ingestemd met uitstel (Algemene wet bestuursrecht, art. 4:13 en 4:15).',
    staatStil: false,
  },
  uitstel: [{ ingestemdOp: '2027-02-17', weg: 'e-mail', eersteDag: '2027-03-01', laatsteDag: '2027-03-14' }],
};

/** Een vastgestelde en bekendgemaakte afwijzing: er is geen aanbieder en geen toewijzing. */
export const bekendgemaakteJeugdafwijzing: JeugdbesluitVoorbereiden = {
  ...afwijzendJeugdbesluit,
  stand: 'bekendgemaakt',
  besluit: {
    sjabloonversie: 'afwijzing 2026-12',
    uitkomst: 'afwijzing',
    dagtekening: '2027-02-22',
    aanvraagdatum: '2027-02-08',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kai Synthetisch',
    besluit: 'Wij wijzen uw aanvraag van 8 februari 2027 om ambulante jeugdhulp voor Kai Synthetisch af.',
    gronden: [
      {
        grond: 'eigen mogelijkheden',
        artikel: 'art. 2.3 lid 1, en Verordening jeugdhulp Vlietdorp 2027 (synthetisch), art. 5',
        uitleg: 'Uw gezin kan dit oplossen zonder jeugdhulp van de gemeente: zelf, of met hulp van mensen om u heen.',
      },
      {
        grond: 'werkt niet mee',
        artikel: 'art. 8.1.2 lid 3',
        uitleg:
          'Wij konden niet vaststellen of uw kind jeugdhulp nodig heeft, omdat er niet is meegewerkt aan ons onderzoek. Wij vroegen hierom op 10 februari 2027 en 15 februari 2027.',
      },
    ],
    gevraagd: 'Synthetisch: een gesprek met u en Kai samen.',
    motivering: 'Synthetisch: oma past elke middag op en school helpt met een vast ritme. Dat is genoeg.',
    wettelijkVoorschrift: afwijzendJeugdbesluit.vast.wettelijkVoorschrift,
    rechtsmiddelen: leegJeugdbesluit.vast.rechtsmiddelen,
    bezwaarTot: '2027-04-05',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager sociaal domein',
    mandaatbesluit: 'Mandaatbesluit sociaal domein Vlietdorp 2026 (synthetisch)',
  },
};

/** Een afwijzing voor een ouder die niet instemde met het portaal: de consulent verstuurt haar per post. */
export const teVersturenJeugdafwijzing: JeugdbesluitVoorbereiden = {
  ...afwijzendJeugdbesluit,
  stand: 'vastgesteld, nog te versturen',
};

const gevraagd = { ontvangenOp: null, weg: null };
const verslag = { stuk: 1, omschrijving: 'Synthetisch: het laatste verslag van school', ...gevraagd };
const medicijnen = { stuk: 2, omschrijving: 'Synthetisch: welke medicijnen Kai gebruikt', ...gevraagd };
const wachtend: NonNullable<JeugdbesluitVoorbereiden['aanvulling']> = {
  stand: 'wacht',
  stukken: [verslag, medicijnen],
  gevraagdOp: '2027-02-17',
  uiterlijk: '2027-02-24',
  kanaal: 'portaal',
  verstuurd: true,
  opnieuw: false,
  nietBehandelenTotEnMet: null,
};

/** De gemeente vroeg de ouder om twee dingen en wacht nog (R-094): de beslistermijn staat stil. */
export const aanvullingVanDeOuderAfwachten: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  beslissing: {
    einddatum: null,
    uitleg:
      'De gemeente wacht op een aanvulling van de aanvraag. Daarom staat de termijn om te beslissen stil vanaf 18 februari 2027. De dagen waarop de gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    staatStil: true,
  },
  aanvulling: wachtend,
};

/** Per post, en de brief is nog niet geopend: de vraag telt nog niet en de termijn loopt door. */
export const aanvulbriefNogNietOpDePost: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  aanvulling: { ...wachtend, kanaal: 'post', verstuurd: false },
};

/** De brief ging niet op tijd open: de ouder kreeg de vraag niet, en de consulent mag haar opnieuw stellen. */
export const aanvulbriefNooitGeopend: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  aanvulling: { ...wachtend, stand: 'termijn verstreken', kanaal: 'post', verstuurd: false, opnieuw: true },
};

/** De laatste dag is voorbij en er ontbreekt nog iets: besluiten de aanvraag niet te behandelen kan. */
export const aanvullingVanDeOuderNietOpTijd: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  beslissing: {
    einddatum: '2027-04-12',
    uitleg:
      'De gemeente beslist uiterlijk op 12 april 2027: acht weken en 7 dagen na de aanvraag van 8 februari 2027. De 7 dagen tellen erbij, omdat de gemeente zo lang op een aanvulling van de aanvraag wachtte (Algemene wet bestuursrecht, art. 4:13 en 4:15).',
    staatStil: false,
  },
  aanvulling: {
    ...wachtend,
    stand: 'termijn verstreken',
    stukken: [{ ...verslag, ontvangenOp: '2027-02-22', weg: 'e-mail' }, medicijnen],
    nietBehandelenTotEnMet: '2027-03-24',
  },
};

/** Een opgeslagen concept om de aanvraag niet te behandelen: de beoordeling en de woonplaats houden het niet tegen. */
export const jeugdaanvraagNietBehandelen: JeugdbesluitVoorbereiden = {
  ...aanvullingVanDeOuderNietOpTijd,
  stand: 'concept',
  versie: 1,
  opgeslagenOp: '2027-02-25T10:30:00.000Z',
  uitkomst: 'niet behandelen',
  motivering: 'Synthetisch: zonder deze gegevens kunnen wij niet bepalen welke hulp past.',
  vast: { ...leegJeugdbesluit.vast, wettelijkVoorschrift: 'Algemene wet bestuursrecht, art. 4:5' },
  ontbreekt: [],
  beoordelingOntbreekt: [],
  woonplaatsHoudtTegen: null,
};

/** Na het aanbieden kwam er nog iets binnen: de consulent biedt het opnieuw aan. */
export const aanvullingNaHetAanbiedenJeugd: JeugdbesluitVoorbereiden = {
  ...conceptJeugdbesluit,
  aanvulling: {
    ...wachtend,
    stand: 'compleet',
    stukken: [
      { ...verslag, ontvangenOp: '2027-02-22', weg: 'e-mail' },
      { ...medicijnen, ontvangenOp: '2027-02-23', weg: 'telefoon' },
    ],
  },
  aanvullingOntvangen: true,
};

/** Het voorstel om niet te behandelen kan niet meer worden vastgesteld: de vier weken zijn voorbij. */
export const nietBehandelenVoorbijJeugd: JeugdbesluitVoorbereiden = {
  ...jeugdaanvraagNietBehandelen,
  aanvulling: jeugdaanvraagNietBehandelen.aanvulling && {
    ...jeugdaanvraagNietBehandelen.aanvulling,
    nietBehandelenTotEnMet: null,
  },
  nietBehandelenVoorbij: true,
};

/** Vastgesteld en bekendgemaakt dat de gemeente de aanvraag niet behandelt. */
export const bekendgemaaktNietBehandelen: JeugdbesluitVoorbereiden = {
  ...jeugdaanvraagNietBehandelen,
  stand: 'bekendgemaakt',
  besluit: {
    sjabloonversie: 'niet behandelen 2026-12',
    uitkomst: 'niet behandelen',
    dagtekening: '2027-02-26',
    aanvraagdatum: '2027-02-08',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kai Synthetisch',
    besluit:
      'Wij behandelen uw aanvraag van 8 februari 2027 om ambulante jeugdhulp voor Kai Synthetisch niet, omdat wij niet alles hebben wat daarvoor nodig is.',
    ontbreekt: ['Synthetisch: welke medicijnen Kai gebruikt'],
    gevraagdOp: '2027-02-17',
    uiterlijk: '2027-02-24',
    nieuweAanvraag: 'U kunt opnieuw een aanvraag doen. Dan telt de dag van uw nieuwe aanvraag.',
    motivering: 'Synthetisch: zonder deze gegevens kunnen wij niet bepalen welke hulp past.',
    wettelijkVoorschrift: 'Algemene wet bestuursrecht, art. 4:5',
    rechtsmiddelen: leegJeugdbesluit.vast.rechtsmiddelen,
    bezwaarTot: '2027-04-09',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager sociaal domein',
    mandaatbesluit: 'Mandaatbesluit sociaal domein Vlietdorp 2026 (synthetisch)',
  },
};

const verwezen = jeugdzaakNaVerwijzingGetoetst.verwijzing;
if (verwezen === null) throw new Error('Het voorbeeld van een verwijzing ontbreekt');
const { gevraagd: verzoek, gezagsdragers } = verwezen;

/** Na een verwijzing (R-114): het concept begint met wat de aanbieder vroeg. Nog niets getoetst, en het gezag nog niet opgevraagd. */
export const leegBesluitNaVerwijzing: JeugdbesluitVoorbereiden = {
  ...leegJeugdbesluit,
  datumVanOntvangst: jeugdzaakNaVerwijzing.datumVanOntvangst,
  beslissing: jeugdzaakNaVerwijzing.beslissing,
  aanbieders: leegJeugdbesluit.aanbieders.slice(0, 1),
  afwijzingsgronden: [],
  aanbieder: 'jeugdhulp-de-vlinder',
  ingangsdatum: '2027-03-22',
  einddatum: '2027-09-19',
  omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
  verwijzing: {
    gevraagd: verzoek,
    onbeantwoord: ['toets woonplaats', 'toets verwijzing', 'toets contract'],
    toetsHoudtTegen: null,
    gezagHoudtTegen: 'gezag niet vastgesteld',
    buitenDezeRonde: null,
    gezagsdragers: [],
    teKiezenGezagsdragers: [],
  },
  vast: { ...leegJeugdbesluit.vast, wettelijkVoorschrift: 'Jeugdwet, art. 2.3 en art. 2.6 lid 1 onder e' },
  ontbreekt: ['motivering'],
  beoordelingOntbreekt: [],
};

/** Alles getoetst en ingevuld; de aanbieder kent nog geen ouder, dus de consulent kan er een kiezen. */
export const conceptNaVerwijzing: JeugdbesluitVoorbereiden = {
  ...leegBesluitNaVerwijzing,
  stand: 'concept',
  versie: 1,
  opgeslagenOp: '2027-03-17T10:30:00.000Z',
  uitkomst: 'toekenning',
  motivering: 'De huisarts verwees Kai, en de gevraagde hulp past binnen het contract. (synthetisch)',
  verwijzing: leegBesluitNaVerwijzing.verwijzing && {
    ...leegBesluitNaVerwijzing.verwijzing,
    onbeantwoord: [],
    gezagHoudtTegen: null,
    gezagsdragers,
    teKiezenGezagsdragers: gezagsdragers.map(({ id, naam }) => ({ id, naam })),
  },
  ontbreekt: [],
  woonplaatsHoudtTegen: null,
};

/** Vastgesteld: twee ouders, en één brief is al geopend. */
export const teVersturenNaVerwijzing: JeugdbesluitVoorbereiden = {
  ...conceptNaVerwijzing,
  stand: 'vastgesteld, nog te versturen',
  verwijzing: conceptNaVerwijzing.verwijzing && {
    ...conceptNaVerwijzing.verwijzing,
    gezagsdragers: jeugdzaakNaVerwijzingTeVersturen.verwijzing?.gezagsdragers ?? [],
  },
};

/** Toegekend is één uur, terwijl de aanbieder er twee vroeg: dat staat in het besluit. */
export const bekendgemaaktNaVerwijzing: JeugdbesluitVoorbereiden = {
  ...conceptNaVerwijzing,
  stand: 'bekendgemaakt',
  omvang: { volume: 1, eenheid: 'uur', frequentie: 'per week' },
  besluit: {
    sjabloonversie: 'na verwijzing 2027-01',
    dagtekening: '2027-03-18',
    aanvraagdatum: '2027-03-15',
    voorziening: 'ambulante jeugdhulp',
    kind: 'Kai Synthetisch',
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    besluit:
      'Op 15 maart 2027 vroeg Jeugdhulp De Vlinder (synthetisch) ons om ambulante jeugdhulp voor Kai Synthetisch, na een verwijzing door de huisarts. Wij kennen die hulp toe, in natura: 1 uur per week, van 22 maart 2027 tot en met 19 september 2027, door Jeugdhulp De Vlinder (synthetisch).',
    ingangsdatum: '2027-03-22',
    einddatum: '2027-09-19',
    omvang: { volume: 1, eenheid: 'uur', frequentie: 'per week' },
    naVerwijzing: { verwijzer: 'huisarts', afwijking: 'De aanbieder vroeg om 2 uur per week.' },
    motivering: 'Kai krijgt op school ook al begeleiding. Daarom is een uur per week genoeg. (synthetisch)',
    wettelijkVoorschrift: leegBesluitNaVerwijzing.vast.wettelijkVoorschrift,
    rechtsmiddelen: leegJeugdbesluit.vast.rechtsmiddelen,
    bezwaarTot: '2027-04-30',
    namens: 'namens het college van burgemeester en wethouders van Vlietdorp, teammanager sociaal domein',
    mandaatbesluit: 'Mandaatbesluit sociaal domein Vlietdorp 2026 (synthetisch)',
  },
  verzondenOp: '2027-03-19',
};
