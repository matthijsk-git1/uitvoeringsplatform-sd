import { type Jeugddossier, type Jeugdtoewijzing, type Jeugdzaak, jeugdzaakSchema } from '../bff/jeugd';
import type { Verwijzing } from '../bff/verwijzing';

// Eén aanvraag voor jeugdhulp zoals de jeugdconsulent haar ziet (`GET /api/jeugd/aanvragen/:id`, R-041 van jeugd).
// Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdzaakSchema;

/** Toegewezen en nog niet opgepakt. */
export const jeugdzaak: Jeugdzaak = {
  id: 'JA-1',
  zaaknummer: '2026-000041',
  weg: 'portaal',
  datumVanOntvangst: '2027-02-08',
  voorziening: 'ambulante jeugdhulp',
  beslissing: {
    einddatum: '2027-04-05',
    uitleg:
      'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
    staatStil: false,
  },
  termijn: { status: 'ruim', resterendeDagen: 20 },
  stand: 'toegewezen',
  besluit: 'geen concept',
  taken: [],
  wachtOp: 'consulent',
  hulpvraag: 'Mijn kind slaapt slecht en wil niet naar school. (synthetisch)',
  verwijzing: null,
  kind: { naam: 'Kai Synthetisch', leeftijd: 7, wordtTwaalfOp: null },
  aanvrager: { naam: 'Olga Synthetisch' },
  instemmingPortaal: true,
  gezag: { antwoord: 'eenhoofdig ouderlijk gezag', inOnderzoek: false, op: '2027-02-08T09:15:00.000Z' },
  andereOuder: { nodig: false, houdtTegen: null, uitkomsten: [] },
  blokkade: null,
  intrekking: null,
  woonplaats: { houdtTegen: 'woonplaats niet vastgelegd', vastgelegd: null },
  toewijzing: null,
  dossier: { geslotenOp: null, openstaand: ['besluit niet bekendgemaakt'], bezwaarTot: null, bewaring: null },
};

export const jeugdzaakInBehandeling: Jeugdzaak = { ...jeugdzaak, stand: 'in behandeling' };

/** Twee redenen waarom het besluit straks per post gaat: geen berichten via het portaal, en een kind dat bijna twaalf is. */
export const jeugdzaakBijnaTwaalfZonderPortaal: Jeugdzaak = {
  ...jeugdzaak,
  kind: { naam: 'Kai Synthetisch', leeftijd: 11, wordtTwaalfOp: '2027-03-15' },
  instemmingPortaal: false,
};

/** De bron noemt het gezag, maar zegt erbij dat het in onderzoek is: de ouder kan in het portaal nu niets. */
export const jeugdzaakInOnderzoek: Jeugdzaak = {
  ...jeugdzaakInBehandeling,
  gezag: { antwoord: 'eenhoofdig ouderlijk gezag', inOnderzoek: true, op: '2027-02-16T08:40:00.000Z' },
};

/** Twee ouders hebben samen het gezag, en er is nog niets over de andere ouder vastgelegd. */
export const jeugdzaakMetAndereOuder: Jeugdzaak = {
  ...jeugdzaakInBehandeling,
  gezag: { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: '2027-02-08T09:15:00.000Z' },
  andereOuder: { nodig: true, houdtTegen: 'andere ouder niet vastgelegd', uitkomsten: [] },
};

/** Eerst niet bereikt, daarna bezwaar: een taak, en het besluit kan niet worden vastgesteld. */
export const jeugdzaakMetBezwaar: Jeugdzaak = {
  ...jeugdzaakMetAndereOuder,
  taken: ['andere ouder'],
  andereOuder: {
    nodig: true,
    houdtTegen: 'bezwaar van de andere ouder',
    uitkomsten: [
      { uitkomst: 'bezwaar', dag: '2027-02-16', manier: 'gesprek', vastgelegdOp: '2027-02-16T13:05:00.000Z' },
      { uitkomst: 'niet bereikt', dag: '2027-02-11', manier: 'telefoon', vastgelegdOp: '2027-02-11T10:40:00.000Z' },
    ],
  },
};

/** De laatste uitkomst telt: geen bezwaar gebleken, dus niets houdt het besluit tegen. */
export const jeugdzaakZonderBezwaar: Jeugdzaak = {
  ...jeugdzaakMetAndereOuder,
  andereOuder: {
    nodig: true,
    houdtTegen: null,
    uitkomsten: [
      {
        uitkomst: 'geen bezwaar gebleken',
        dag: '2027-02-18',
        manier: 'telefoon',
        vastgelegdOp: '2027-02-18T08:30:00.000Z',
      },
    ],
  },
};

/** De aanvrager is geblokkeerd, en het kind is intussen twaalf. */
export const jeugdzaakGeblokkeerd: Jeugdzaak = {
  ...jeugdzaakInBehandeling,
  taken: ['kind twaalf geworden'],
  kind: { naam: 'Kai Synthetisch', leeftijd: 12, wordtTwaalfOp: null },
  blokkade: { reden: 'uitspraak nog niet in de bron', sinds: '2027-02-12T14:20:00.000Z' },
};

export const jeugdzaakMetWoonplaats: Jeugdzaak = {
  ...jeugdzaakInBehandeling,
  woonplaats: {
    houdtTegen: null,
    vastgelegd: { uitkomst: 'in deze gemeente', grond: 'woonadres', vastgelegdOp: '2027-02-16T09:20:00.000Z' },
  },
};

/** Een andere gemeente is verantwoordelijk: deze gemeente kan niet besluiten. */
export const jeugdzaakInAndereGemeente: Jeugdzaak = {
  ...jeugdzaakInBehandeling,
  woonplaats: {
    houdtTegen: 'woonplaats in een andere gemeente',
    vastgelegd: {
      uitkomst: 'in een andere gemeente',
      grond: 'woonadres voor het verblijf',
      vastgelegdOp: '2027-02-16T09:20:00.000Z',
    },
  },
};

/** Na het bekendmaken op 22 februari 2027; `openstaand` is wat het sluiten nog tegenhoudt. */
const openDossier = (...openstaand: Jeugddossier['openstaand']): Jeugddossier => ({
  geslotenOp: null,
  openstaand,
  bezwaarTot: '2027-04-05',
  bewaring: null,
});

/** Na het besluit, bij gezamenlijk gezag: twee taken die de consulent zelf afsluit. */
export const jeugdzaakNaHetBesluit: Jeugdzaak = {
  ...jeugdzaakZonderBezwaar,
  termijn: null,
  besluit: 'bekendgemaakt',
  taken: ['bevoegdheid veranderd', 'bekendmaking aan de andere ouder'],
  woonplaats: jeugdzaakMetWoonplaats.woonplaats,
  dossier: openDossier('open taak'),
  toewijzing: {
    toewijzingsnummer: 12,
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    stand: 'geaccepteerd',
    redenNietViaBerichtenverkeer: null,
    magOpnieuwVersturen: false,
    magZelfAfronden: false,
    afrondingen: [],
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-02-22T10:00:00.000Z',
        stand: 'geaccepteerd',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
    ],
  },
};

const metToewijzing = (
  taken: Jeugdzaak['taken'],
  anders: Partial<Jeugdtoewijzing>,
  dossier: Jeugddossier = openDossier('open taak'),
): Jeugdzaak => ({
  ...jeugdzaakMetWoonplaats,
  termijn: null,
  besluit: 'bekendgemaakt',
  taken,
  toewijzing: {
    toewijzingsnummer: 12,
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    stand: 'geen bericht',
    redenNietViaBerichtenverkeer: null,
    magOpnieuwVersturen: false,
    magZelfAfronden: false,
    afrondingen: [],
    berichten: [],
    ...anders,
  },
  dossier,
});

/** De aanbieder keurde het bericht af: een taak, en de consulent kan de toewijzing opnieuw versturen (R-045). */
export const jeugdzaakToewijzingAfgekeurd = metToewijzing(['toewijzing: afgekeurd'], {
  stand: 'afgekeurd',
  magOpnieuwVersturen: true,
  berichten: [
    {
      aanleiding: 'bekendmaking',
      gemaaktOp: '2027-02-22T10:00:00.000Z',
      stand: 'afgekeurd',
      retourcodes: ['0001'],
      uitkomstOnbekendOp: null,
    },
  ],
});

/** Opnieuw verstuurd: het nieuwe bericht staat klaar, met hetzelfde nummer. */
export const jeugdzaakToewijzingOpnieuw = metToewijzing(
  [],
  {
    stand: 'klaargezet',
    berichten: [
      {
        aanleiding: 'opnieuw versturen',
        gemaaktOp: '2027-02-23T09:30:00.000Z',
        stand: 'klaargezet',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-02-22T10:00:00.000Z',
        stand: 'afgekeurd',
        retourcodes: ['0001'],
        uitkomstOnbekendOp: null,
      },
    ],
  },
  openDossier('toewijzing onderweg'),
);

/** Vlak voor het versturen bleek het gezag veranderd: het bericht blijft liggen (R-044). */
export const jeugdzaakToewijzingWacht = metToewijzing(
  ['toewijzing: gezagsdrager veranderd'],
  {
    stand: 'klaargezet',
    magZelfAfronden: true,
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-02-22T10:00:00.000Z',
        stand: 'klaargezet',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
    ],
  },
  openDossier('toewijzing onderweg', 'open taak'),
);

/** Zoals hierboven, maar van een eerdere poging is niet bekend of het bericht aankwam (AUD-044): de aanbieder kan het al hebben. */
export const jeugdzaakToewijzingUitkomstOnbekend = metToewijzing(
  ['toewijzing: gezagsdrager veranderd'],
  {
    stand: 'klaargezet',
    magZelfAfronden: true,
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-02-22T10:00:00.000Z',
        stand: 'klaargezet',
        retourcodes: [],
        uitkomstOnbekendOp: '2027-02-22T10:01:00.000Z',
      },
    ],
  },
  openDossier('toewijzing onderweg', 'open taak'),
);

/** De consulent trok het wachtende bericht in en zei hoe het verder gaat (R-044): geen taak meer, en het dossier kan dicht. */
export const jeugdzaakToewijzingAfgerond = metToewijzing(
  [],
  {
    stand: 'ingetrokken',
    afrondingen: [
      {
        reden: 'gezagsdrager veranderd',
        uitkomst: 'hulp op een andere manier toegewezen',
        toelichting: 'De voogd en de aanbieder spraken telefonisch af wanneer de hulp begint. (synthetisch)',
        vastgelegdOp: '2027-03-01T13:05:00.000Z',
      },
    ],
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-02-22T10:00:00.000Z',
        stand: 'ingetrokken',
        retourcodes: [],
        uitkomstOnbekendOp: null,
      },
    ],
  },
  openDossier(),
);

/** De consulent koos bij het besluit voor geen bericht: de aanbieder hoort het van hem. */
export const jeugdzaakZonderBericht = metToewijzing(['toewijzing: niet via het berichtenverkeer'], {
  redenNietViaBerichtenverkeer: 'Het adres moet geheim blijven. (synthetisch)',
});

const geaccepteerd: Partial<Jeugdtoewijzing> = {
  stand: 'geaccepteerd',
  berichten: [
    {
      aanleiding: 'bekendmaking',
      gemaaktOp: '2027-02-22T10:00:00.000Z',
      stand: 'geaccepteerd',
      retourcodes: [],
      uitkomstOnbekendOp: null,
    },
  ],
};

/** Besloten, geleverd bij de aanbieder en geen taken: de consulent kan het dossier sluiten (R-046). */
export const jeugdzaakTeSluiten = metToewijzing([], geaccepteerd, openDossier());

/** De kennisgever is nog niet klaar met de mail over het besluit. */
export const jeugdzaakMailOnderweg = metToewijzing([], geaccepteerd, openDossier('mail niet verstuurd'));

const geslotenDossier: Jeugddossier = {
  geslotenOp: '2027-03-22T09:15:00.000Z',
  openstaand: [],
  bezwaarTot: '2027-04-05',
  bewaring: {
    categorie: { nummer: '8.1.2', omschrijving: 'Individuele jeugdhulpvoorziening verstrekt' },
    grondslag: 'Selectielijst gemeenten 2020, 8.1.2',
    bewaartermijnJaren: 20,
    laatsteWijziging: '2027-03-22',
    vroegsteDagVanVernietigen: '2047-09-30',
  },
};
const gesloten = (zaak: Jeugdzaak, dossier: Jeugddossier = geslotenDossier): Jeugdzaak => ({
  ...zaak,
  termijn: null,
  stand: 'gesloten',
  dossier,
});

/** Gesloten: de categorie, de laatste wijziging en de vroegste dag; de hulp loopt tot en met 30 september 2027. */
export const jeugdzaakGesloten = gesloten(jeugdzaakTeSluiten);

/** De gemeente heeft voor Jeugd geen categorie ingericht: geen termijn, en geen gok. */
export const jeugdzaakGeslotenZonderCategorie = gesloten(jeugdzaakTeSluiten, {
  ...geslotenDossier,
  bewaring: 'geen categorie',
});

/** De aanbieder keurde af nadat de consulent het dossier sloot: één taak, en het dossier blijft dicht. */
export const jeugdzaakLaatAntwoord = gesloten(
  metToewijzing(['retourbericht na sluiten'], {
    stand: 'afgekeurd',
    berichten: [
      {
        aanleiding: 'bekendmaking',
        gemaaktOp: '2027-02-22T10:00:00.000Z',
        stand: 'afgekeurd',
        retourcodes: ['0001'],
        uitkomstOnbekendOp: null,
      },
    ],
  }),
);

/** Vastgesteld voor een ouder die niet instemde met het portaal: de consulent moet het besluit nog versturen. */
export const jeugdzaakBesluitTeVersturen: Jeugdzaak = {
  ...jeugdzaakMetWoonplaats,
  besluit: 'vastgesteld, nog te versturen',
  taken: ['besluit versturen'],
  instemmingPortaal: false,
};

/** De jeugdbesluitvormer stuurde het aangeboden besluit terug (R-043, AUD-066): de consulent is aan zet. */
export const jeugdzaakBesluitTeruggestuurd: Jeugdzaak = {
  ...jeugdzaakMetWoonplaats,
  besluit: 'teruggestuurd',
  taken: ['besluit teruggestuurd'],
};

/** De ouder trok de aanvraag in (R-049): geen besluit, het dossier dicht zonder categorie, en een bericht in het portaal. */
export const jeugdzaakIngetrokken: Jeugdzaak = {
  ...gesloten(jeugdzaakMetWoonplaats, {
    geslotenOp: '2027-03-15T10:00:00.000Z',
    openstaand: [],
    bezwaarTot: null,
    bewaring: 'geen categorie',
  }),
  besluit: 'ingetrokken',
  intrekking: {
    ingetrokkenOp: '2027-03-12',
    weg: 'telefoon',
    vastgelegdOp: '2027-03-15T10:00:00.000Z',
    kanaal: 'portaal',
  },
};

/** Ingetrokken voor een ouder die niet instemde met het portaal: de consulent drukt de bevestiging af. */
export const jeugdzaakIngetrokkenPerPost: Jeugdzaak = {
  ...jeugdzaakIngetrokken,
  instemmingPortaal: false,
  intrekking: jeugdzaakIngetrokken.intrekking && { ...jeugdzaakIngetrokken.intrekking, kanaal: 'post' },
};

/** De gemeente sloot de zaak (R-096); dat is terug te draaien. */
export const jeugdzaakZonderBesluitGesloten: Jeugdzaak = {
  ...jeugdzaakIngetrokken,
  besluit: 'gesloten',
  intrekking: null,
};

export const jeugdzaakDoorgestuurd: Jeugdzaak = { ...jeugdzaakZonderBesluitGesloten, besluit: 'doorgestuurd' };

// Een zaak die met een verwijzing van de huisarts begon (R-111 tot en met R-114 van jeugd; ADR-0058): zonder aanvrager en zonder hulpvraag.
const verwijzing: Verwijzing = {
  aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
  verwijzer: { type: 'huisarts', naam: 'Huisartsenpraktijk De Linde (synthetisch)', code: null },
  gevraagd: {
    referentie: 'DV-2027-77',
    categorie: '45',
    code: '45A04',
    ingangsdatum: '2027-03-22',
    einddatum: '2027-09-19',
    omvang: { volume: 2, eenheid: 'uur', frequentie: 'per week' },
    budget: null,
  },
  commentaar: 'Het eerste gesprek kan al in de week van 22 maart. (synthetisch)',
  gezagsdragerBekend: false,
  buitenDezeRonde: null,
  onbeantwoord: ['toets woonplaats', 'toets verwijzing', 'toets contract'],
  toetsHoudtTegen: null,
  gezag: null,
  gezagHoudtTegen: 'gezag niet vastgesteld',
  gezagsdragers: [],
};
const olga = { id: 'p-olga', naam: 'Olga Synthetisch', geblokkeerd: false, briefGeopendOp: null };
const pim = { id: 'p-pim', naam: 'Pim Synthetisch', geblokkeerd: false, briefGeopendOp: null };

/** Toegewezen en nog niet opgepakt: nog niets getoetst en het gezag nog niet opgevraagd. */
export const jeugdzaakNaVerwijzing: Jeugdzaak = {
  ...jeugdzaak,
  weg: 'verwijzing',
  datumVanOntvangst: '2027-03-15',
  beslissing: {
    einddatum: '2027-03-22',
    uitleg:
      'De aanbieder moet uiterlijk op 22 maart 2027 een toewijzing of een antwoord hebben: vijf werkdagen na het verzoek van 15 maart 2027 (iJw 3.2, OP274).',
    staatStil: false,
  },
  termijn: { status: 'let op', resterendeDagen: 6 },
  hulpvraag: null,
  verwijzing,
  aanvrager: null,
  instemmingPortaal: false,
  gezag: null,
};

export const jeugdzaakNaVerwijzingInBehandeling: Jeugdzaak = { ...jeugdzaakNaVerwijzing, stand: 'in behandeling' };

/** Alles getoetst, en twee ouders met gezag die elk een brief krijgen. */
export const jeugdzaakNaVerwijzingGetoetst: Jeugdzaak = {
  ...jeugdzaakNaVerwijzingInBehandeling,
  woonplaats: jeugdzaakMetWoonplaats.woonplaats,
  gezag: { antwoord: 'gezamenlijk ouderlijk gezag', inOnderzoek: false, op: '2027-03-16T09:05:00.000Z' },
  verwijzing: {
    ...verwijzing,
    onbeantwoord: [],
    gezag: { uitkomst: 'vastgesteld', op: '2027-03-16T09:05:00.000Z' },
    gezagHoudtTegen: null,
    gezagsdragers: [olga, pim],
  },
};

/** De toets houdt het toekennen tegen, en het gezag is in onderzoek. */
export const jeugdzaakNaVerwijzingTegengehouden: Jeugdzaak = {
  ...jeugdzaakNaVerwijzingGetoetst,
  woonplaats: jeugdzaakInAndereGemeente.woonplaats,
  taken: ['gezag vaststellen'],
  gezag: { antwoord: 'eenhoofdig ouderlijk gezag', inOnderzoek: true, op: '2027-03-16T09:05:00.000Z' },
  verwijzing: {
    ...verwijzing,
    onbeantwoord: [],
    toetsHoudtTegen: 'past niet binnen het contract',
    gezag: { uitkomst: 'niet vastgesteld', op: '2027-03-16T09:05:00.000Z' },
    gezagHoudtTegen: 'gezag niet vastgesteld',
  },
};

/** Voor een van de ouders geldt een blokkade, van een eerdere aanvraag. */
export const jeugdzaakNaVerwijzingGeblokkeerd: Jeugdzaak = {
  ...jeugdzaakNaVerwijzingGetoetst,
  taken: ['blokkade bij een ouder'],
  verwijzing: {
    ...verwijzing,
    onbeantwoord: [],
    gezag: { uitkomst: 'vastgesteld', op: '2027-03-16T09:05:00.000Z' },
    gezagHoudtTegen: 'blokkade bij een ouder',
    gezagsdragers: [olga, { ...pim, geblokkeerd: true }],
  },
};

/** Een verwijzer die deze ronde nog niet kan: handel de zaak buiten het platform af. */
export const jeugdzaakBuitenHetPlatform: Jeugdzaak = {
  ...jeugdzaakNaVerwijzingInBehandeling,
  taken: ['buiten het platform afhandelen'],
  verwijzing: {
    ...verwijzing,
    verwijzer: { type: 'gecertificeerde instelling', naam: 'Instelling Zuid (synthetisch)', code: null },
    buitenDezeRonde: 'andere verwijzer',
  },
};

/** Vastgesteld: de brief aan Olga is geopend, die aan Pim nog niet. */
export const jeugdzaakNaVerwijzingTeVersturen: Jeugdzaak = {
  ...jeugdzaakNaVerwijzingGetoetst,
  besluit: 'vastgesteld, nog te versturen',
  taken: ['besluit versturen'],
  verwijzing: jeugdzaakNaVerwijzingGetoetst.verwijzing && {
    ...jeugdzaakNaVerwijzingGetoetst.verwijzing,
    gezagsdragers: [{ ...olga, briefGeopendOp: '2027-03-18T08:30:00.000Z' }, pim],
  },
};
