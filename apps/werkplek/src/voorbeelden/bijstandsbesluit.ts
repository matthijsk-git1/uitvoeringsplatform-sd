import type { Bijstandsberekening } from '../../../api/src/inkomen/domain/bijstandsberekening';
import { type Besluitkern, GEEN_KEUZES, schrijfBesluit } from '../../../api/src/inkomen/domain/inkomensbesluit';
import { kalenderdatum } from '../../../api/src/kalender/domain/kalenderdatum';
import { type Bijstandsbesluit, bijstandsbesluitSchema, type Bijstandsbesluittekst } from '../bff/bijstandsbesluit';
import { deelZelfDragen } from './bijstandsberekening';

// Voorbeelden van het besluit op een aanvraag voor bijzondere bijstand (`GET /api/inkomen/aanvragen/:id/besluit`, R-068 van inkomen; Nora uit V-I3), met de
// brief uit het sjabloon van de API. Alleen synthetisch, met vaste datums. Elke andere export dan `schema` is een voorbeeld.

export const schema = bijstandsbesluitSchema;

const MOTIVERING =
  'Synthetische motivering: u heeft een advocaat met een toevoeging, en de Raad voor Rechtsbijstand stelde uw eigen bijdrage vast op € 424,00.';

function brief(
  kern: Besluitkern,
  motivering: string,
  afwijking: string | null = null,
  gerekend = true,
): Bijstandsbesluittekst {
  const { berekening, uitleg, ...rest } = schrijfBesluit({
    gemeente: 'Vlietdorp',
    aanvraagdatum: kalenderdatum('2027-02-08'),
    kern,
    keuzes: {
      ...GEEN_KEUZES,
      motivering,
      afwijking: afwijking !== null && kern.soort === 'toekenning' ? { bedrag: kern.bedrag, reden: afwijking } : null,
    },
    // Hetzelfde antwoord, zonder de merktypes van de API.
    berekening: gerekend ? (deelZelfDragen as unknown as Bijstandsberekening) : null,
    ondertekening: { functie: 'teammanager Inkomen', mandaatbesluit: 'Mandaatbesluit Inkomen 2027 (synthetisch)' },
  });
  return { ...rest, berekening: [...berekening], uitleg: [...uitleg] };
}

const TOEKENNING = { soort: 'toekenning', bedrag: deelZelfDragen.bijstand } as Extract<
  Besluitkern,
  { soort: 'toekenning' }
>;

/** Het voorstel uit de berekening; er is nog niets opgeslagen. */
export const nogGeenBesluit: Bijstandsbesluit = {
  aanvraag: 'IA-1',
  zaaknummer: '2027-000007',
  aan: 'Nora Synthetisch',
  stand: 'geen concept',
  versie: 0,
  opgeslagenOp: null,
  motivering: '',
  weigertOmDrempel: null,
  afwijking: null,
  voorstel: { ...TOEKENNING, drempelkeuze: false, afwijkenTot: 42_400 },
  rustOp: { beoordeling: 1, berekening: 1, feit: 4 },
  veranderd: false,
  draagkrachtNu: null,
  inrichtingVeranderd: false,
  ingesteld: true,
  ontbreekt: ['motivering'],
  eerstLatenReageren: false,
  teruggestuurd: null,
  tekst: null,
  bekendmaking: null,
};

export const besluitZonderBerekening: Bijstandsbesluit = {
  ...nogGeenBesluit,
  voorstel: { soort: 'geen', reden: 'berekening nodig' },
  rustOp: { beoordeling: 1, berekening: null, feit: 4 },
};

export const besluitInConcept: Bijstandsbesluit = {
  ...nogGeenBesluit,
  stand: 'concept',
  versie: 1,
  opgeslagenOp: '2027-02-18T09:40:00.000Z',
  motivering: MOTIVERING,
  ontbreekt: [],
  tekst: brief(TOEKENNING, MOTIVERING),
};

export const besluitAangeboden: Bijstandsbesluit = { ...besluitInConcept, stand: 'wacht op vaststellen', versie: 2 };

export const besluitTeruggestuurd: Bijstandsbesluit = {
  ...besluitAangeboden,
  stand: 'teruggestuurd',
  teruggestuurd: {
    reden: 'Synthetische reden: schrijf ook waarom de aanvraag op tijd was.',
    op: '2027-02-19T08:15:00.000Z',
  },
};

/** V-I22: na het opslaan verbruikte een ander besluit draagkracht van deze inwoner. */
export const besluitVerouderd: Bijstandsbesluit = {
  ...besluitInConcept,
  voorstel: { soort: 'geen', reden: 'berekening verouderd' },
  veranderd: true,
  draagkrachtNu: 5_000,
  tekst: null,
};

/** V-I20: de kosten komen niet boven het drempelbedrag uit; de consulent kiest. */
export const besluitMetDrempelkeuze: Bijstandsbesluit = {
  ...nogGeenBesluit,
  voorstel: { ...TOEKENNING, bedrag: 9_800, drempelkeuze: true, afwijkenTot: null },
  ontbreekt: ['keuze over het drempelbedrag', 'motivering'],
};

/** Afwijzen om de draagkracht, op een inkomen dat de gemeente zelf vastlegde. */
export const besluitAfwijzen: Bijstandsbesluit = {
  ...nogGeenBesluit,
  voorstel: { soort: 'afwijzing', grond: 'draagkracht', drempelkeuze: false, afwijkenTot: 42_400 },
  eerstLatenReageren: true,
};

/** Afgewezen om een nee bij de beoordeling: er is niets berekend. */
export const afwijzingZonderBerekening: Bijstandsbesluit = {
  ...besluitAangeboden,
  motivering: 'Synthetische motivering: de Raad voor Rechtsbijstand trok uw toevoeging in.',
  voorstel: { soort: 'afwijzing', grond: 'noodzaak', drempelkeuze: false, afwijkenTot: null },
  rustOp: { beoordeling: 3, berekening: null, feit: 4 },
  tekst: brief(
    { soort: 'afwijzing', grond: 'noodzaak' },
    'Synthetische motivering: de Raad voor Rechtsbijstand trok uw toevoeging in.',
    null,
    false,
  ),
};

/** De gemeente stelde de ondertekening voor Inkomen nog niet in. */
export const besluitZonderOndertekening: Bijstandsbesluit = {
  ...besluitInConcept,
  ingesteld: false,
  tekst: { ...brief(TOEKENNING, MOTIVERING), namens: null, mandaatbesluit: null },
};

/** Toch meer dan berekend, met de reden (Awb 4:84). */
export const besluitMetAfwijking: Bijstandsbesluit = {
  ...besluitInConcept,
  afwijking: { bedrag: 42_400, reden: 'Synthetische reden: zelf betalen brengt u onevenredig in de problemen.' },
  tekst: brief(
    { ...TOEKENNING, bedrag: 42_400 as typeof TOEKENNING.bedrag },
    MOTIVERING,
    'Synthetische reden: zelf betalen brengt u onevenredig in de problemen.',
  ),
};

/** Vastgesteld; de inwoner koos niet voor het portaal. */
export const besluitNogTeVersturen: Bijstandsbesluit = {
  ...besluitAangeboden,
  stand: 'vastgesteld, nog te versturen',
  tekst: { ...brief(TOEKENNING, MOTIVERING), kenmerk: 'B-2027-000012', dagtekening: '2027-02-22' },
};

export const besluitBekendgemaakt: Bijstandsbesluit = {
  ...besluitNogTeVersturen,
  stand: 'bekendgemaakt',
  bekendmaking: { kanaal: 'portaal', bekendgemaaktOp: '2027-02-22', bezwaarTot: '2027-04-05' },
};

export const besluitVerstuurd: Bijstandsbesluit = {
  ...besluitBekendgemaakt,
  bekendmaking: { kanaal: 'post', bekendgemaaktOp: '2027-02-23', bezwaarTot: '2027-04-06' },
};
