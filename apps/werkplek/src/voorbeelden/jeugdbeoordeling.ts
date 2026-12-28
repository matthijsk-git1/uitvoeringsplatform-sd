import { type Jeugdbeoordeling, jeugdbeoordelingSchema } from '../bff/jeugdbeoordeling';

// De beoordeling van een aanvraag voor jeugdhulp (`GET` en `PUT /api/jeugd/aanvragen/:id/beoordeling`, R-042 van jeugd).
// Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdbeoordelingSchema;

export const legeBeoordeling: Jeugdbeoordeling = {
  aanvraag: 'JA-1',
  zaaknummer: '2026-000041',
  versie: 0,
  opgeslagenOp: null,
  hulpvraag: '',
  problemen: '',
  nodigeHulp: '',
  eigenMogelijkheden: '',
  andereWet: '',
  betrokkenheidKind: '',
  verantwoordelijke: '',
  ontbreekt: [
    'hulpvraag',
    'problemen',
    'nodige hulp naar aard en omvang',
    'eigen mogelijkheden van gezin en netwerk',
    'andere wet',
    'betrokkenheid van het kind',
    'verantwoordelijke',
  ],
};

export const halveBeoordeling: Jeugdbeoordeling = {
  ...legeBeoordeling,
  versie: 1,
  opgeslagenOp: '2027-02-15T10:30:00.000Z',
  hulpvraag: 'Hulp bij het slapen en bij het naar school gaan. (synthetisch)',
  problemen: 'Slaapt slecht sinds de verhuizing. (synthetisch)',
  ontbreekt: legeBeoordeling.ontbreekt.slice(2),
};

export const volledigeBeoordeling: Jeugdbeoordeling = {
  ...halveBeoordeling,
  versie: 2,
  opgeslagenOp: '2027-02-17T13:45:00.000Z',
  nodigeHulp: 'Twee uur per week begeleiding thuis, een half jaar. (synthetisch)',
  eigenMogelijkheden: 'Een oma helpt op woensdag. (synthetisch)',
  andereWet: 'Er is geen recht op zorg uit een andere wet. (synthetisch)',
  betrokkenheidKind: 'Het kind vertelde in een gesprek wat het lastig vindt. (synthetisch)',
  verantwoordelijke: 'jeugdprofessional',
  ontbreekt: [],
};
