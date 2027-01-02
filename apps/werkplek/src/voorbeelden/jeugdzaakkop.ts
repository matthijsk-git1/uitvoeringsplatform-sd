import { type Jeugdzaakkop, jeugdzaakkopSchema } from '../bff/jeugd';

// De kop bij de beoordeling, de documenten en het besluit van een aanvraag voor jeugdhulp (`zaakkop`, R-041 van jeugd). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = jeugdzaakkopSchema;

export const kai: Jeugdzaakkop = {
  kind: { naam: 'Kai Synthetisch', leeftijd: 10 },
  aanvrager: { naam: 'Olga Synthetisch' },
  stand: 'in behandeling',
  termijn: { status: 'ruim', resterendeDagen: 46 },
};

/** De gemeente wacht op een aanvulling van de aanvraag (R-094). */
export const kaiStaatStil: Jeugdzaakkop = { ...kai, termijn: { status: 'staat stil', resterendeDagen: null } };

/** Na een verwijzing is er geen aanvrager (R-111). */
export const kaiNaVerwijzing: Jeugdzaakkop = {
  ...kai,
  kind: { naam: 'Kai Synthetisch', leeftijd: 7 },
  aanvrager: null,
  termijn: { status: 'let op', resterendeDagen: 6 },
};

/** Na het bekendmaken loopt er geen termijn meer. */
export const kaiZonderTermijn: Jeugdzaakkop = { ...kai, termijn: null };

/** Na het intrekken is het dossier dicht. */
export const kaiGesloten: Jeugdzaakkop = { ...kaiZonderTermijn, stand: 'gesloten' };
