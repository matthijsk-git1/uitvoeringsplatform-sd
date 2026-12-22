import { type Jeugdzaak, jeugdzaakSchema } from '../bff/jeugd';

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
  hulpvraag: 'Mijn kind slaapt slecht en wil niet naar school. (synthetisch)',
  kind: { naam: 'Kai Synthetisch', leeftijd: 7 },
  aanvrager: { naam: 'Olga Synthetisch' },
};

export const jeugdzaakInBehandeling: Jeugdzaak = { ...jeugdzaak, stand: 'in behandeling' };
