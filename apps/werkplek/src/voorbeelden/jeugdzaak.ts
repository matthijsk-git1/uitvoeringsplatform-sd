import { type Jeugdtoewijzing, type Jeugdzaak, jeugdzaakSchema } from '../bff/jeugd';

// Eén aanvraag voor jeugdhulp zoals de jeugdconsulent haar ziet (`GET /api/jeugd/aanvragen/:id`, R-041 van jeugd).
// Alleen synthetische namen. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdzaakSchema;

/** Toegewezen en nog niet opgepakt. */
export const jeugdzaak: Jeugdzaak = {
  id: 'JA-1',
  datumVanOntvangst: '2027-02-08',
  voorziening: 'ambulante jeugdhulp',
  beslissing: {
    einddatum: '2027-04-05',
    uitleg:
      'De gemeente beslist uiterlijk op 5 april 2027: acht weken na de aanvraag van 8 februari 2027 (Algemene wet bestuursrecht, art. 4:13).',
  },
  stand: 'toegewezen',
  besluit: 'geen concept',
  taken: [],
  hulpvraag: 'Mijn kind slaapt slecht en wil niet naar school. (synthetisch)',
  kind: { naam: 'Kai Synthetisch', leeftijd: 7 },
  aanvrager: { naam: 'Olga Synthetisch' },
  gezag: { antwoord: 'eenhoofdig ouderlijk gezag', inOnderzoek: false, op: '2027-02-08T09:15:00.000Z' },
  andereOuder: { nodig: false, houdtTegen: null, uitkomsten: [] },
  blokkade: null,
  woonplaats: { houdtTegen: 'woonplaats niet vastgelegd', vastgelegd: null },
  toewijzing: null,
};

export const jeugdzaakInBehandeling: Jeugdzaak = { ...jeugdzaak, stand: 'in behandeling' };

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
  kind: { naam: 'Kai Synthetisch', leeftijd: 12 },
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

/** Na het besluit, bij gezamenlijk gezag: twee taken die de consulent zelf afsluit. */
export const jeugdzaakNaHetBesluit: Jeugdzaak = {
  ...jeugdzaakZonderBezwaar,
  besluit: 'bekendgemaakt',
  taken: ['bevoegdheid veranderd', 'bekendmaking aan de andere ouder'],
  woonplaats: jeugdzaakMetWoonplaats.woonplaats,
  toewijzing: {
    toewijzingsnummer: 12,
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    stand: 'geaccepteerd',
    redenNietViaBerichtenverkeer: null,
    magOpnieuwVersturen: false,
    berichten: [
      { aanleiding: 'bekendmaking', gemaaktOp: '2027-02-22T10:00:00.000Z', stand: 'geaccepteerd', retourcodes: [] },
    ],
  },
};

const metToewijzing = (taken: Jeugdzaak['taken'], anders: Partial<Jeugdtoewijzing>): Jeugdzaak => ({
  ...jeugdzaakMetWoonplaats,
  besluit: 'bekendgemaakt',
  taken,
  toewijzing: {
    toewijzingsnummer: 12,
    aanbieder: 'Jeugdhulp De Vlinder (synthetisch)',
    stand: 'geen bericht',
    redenNietViaBerichtenverkeer: null,
    magOpnieuwVersturen: false,
    berichten: [],
    ...anders,
  },
});

/** De aanbieder keurde het bericht af: een taak, en de consulent kan de toewijzing opnieuw versturen (R-045). */
export const jeugdzaakToewijzingAfgekeurd = metToewijzing(['toewijzing: afgekeurd'], {
  stand: 'afgekeurd',
  magOpnieuwVersturen: true,
  berichten: [
    { aanleiding: 'bekendmaking', gemaaktOp: '2027-02-22T10:00:00.000Z', stand: 'afgekeurd', retourcodes: ['0001'] },
  ],
});

/** Opnieuw verstuurd: het nieuwe bericht staat klaar, met hetzelfde nummer. */
export const jeugdzaakToewijzingOpnieuw = metToewijzing([], {
  stand: 'klaargezet',
  berichten: [
    {
      aanleiding: 'opnieuw versturen',
      gemaaktOp: '2027-02-23T09:30:00.000Z',
      stand: 'klaargezet',
      retourcodes: [],
    },
    { aanleiding: 'bekendmaking', gemaaktOp: '2027-02-22T10:00:00.000Z', stand: 'afgekeurd', retourcodes: ['0001'] },
  ],
});

/** Vlak voor het versturen bleek het gezag veranderd: het bericht blijft liggen (R-044). */
export const jeugdzaakToewijzingWacht = metToewijzing(['toewijzing: gezagsdrager veranderd'], {
  stand: 'klaargezet',
  berichten: [
    { aanleiding: 'bekendmaking', gemaaktOp: '2027-02-22T10:00:00.000Z', stand: 'klaargezet', retourcodes: [] },
  ],
});

/** De consulent koos bij het besluit voor geen bericht: de aanbieder hoort het van hem. */
export const jeugdzaakZonderBericht = metToewijzing(['toewijzing: niet via het berichtenverkeer'], {
  redenNietViaBerichtenverkeer: 'Het adres moet geheim blijven. (synthetisch)',
});
