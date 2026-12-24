import { type Besluitmomenten, besluitmomentenSchema } from '../bff/besluit';

export const schema = besluitmomentenSchema;

// Synthetische zaak M-10. Na terugsturen wordt een volgende versie aangeboden.
export const naTerugsturen: Besluitmomenten = [
  { dag: '2027-02-09', soort: 'aangeboden' },
  { dag: '2027-02-10', soort: 'teruggestuurd' },
  { dag: '2027-02-11', soort: 'aangeboden' },
  { dag: '2027-02-12', soort: 'goedgekeurd' },
  { dag: '2027-02-15', soort: 'bekendgemaakt' },
];

/** Zonder instemming met het portaal: vaststellen en bekendmaken zijn twee momenten. */
export const perPost: Besluitmomenten = [
  { dag: '2027-02-09', soort: 'aangeboden' },
  { dag: '2027-02-12', soort: 'goedgekeurd' },
  { dag: '2027-02-15', soort: 'vastgesteld' },
  { dag: '2027-02-17', soort: 'bekendgemaakt' },
];

/** De inwoner trok de aanvraag in na het terugsturen (R-048). */
export const metIntrekking: Besluitmomenten = [
  { dag: '2027-02-09', soort: 'aangeboden' },
  { dag: '2027-02-10', soort: 'teruggestuurd' },
  { dag: '2027-02-11', soort: 'ingetrokken' },
];
