import { type JeugdbesluitVoorbereiden, jeugdbesluitVoorbereidenSchema } from '../bff/jeugdbesluit';

// Het besluit zoals de jeugdconsulent het voorbereidt (`GET` en `PUT /api/jeugd/aanvragen/:id/besluit`, R-043 van jeugd). Alleen
// synthetisch: de aanbieders en de functie bestaan niet. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdbesluitVoorbereidenSchema;

/** Nog niets opgeslagen; de beoordeling en de woonplaats ontbreken ook. */
export const leegJeugdbesluit: JeugdbesluitVoorbereiden = {
  aanvraag: 'JA-1',
  zaaknummer: '2026-000041',
  datumVanOntvangst: '2027-02-08',
  stand: 'geen concept',
  inrichtingVeranderd: false,
  aanbodVeranderd: false,
  productBeeindigd: false,
  teruggestuurd: null,
  versie: 0,
  opgeslagenOp: null,
  aanbieders: [
    { id: 'jeugdhulp-de-vlinder', naam: 'Jeugdhulp De Vlinder (synthetisch)', laatsteDag: null, eersteDag: null },
    { id: 'jeugdhulp-het-kompas', naam: 'Jeugdhulp Het Kompas (synthetisch)', laatsteDag: null, eersteDag: null },
  ],
  aanbieder: null,
  motivering: null,
  ingangsdatum: null,
  einddatum: null,
  omvang: { volume: null, eenheid: null, frequentie: null },
  redenNietViaBerichtenverkeer: null,
  telefoonOuder: null,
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
