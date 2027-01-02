import { z } from 'zod';
import {
  type JeugdDoorgestuurd,
  jeugdDoorgestuurdSchema,
  type JeugdGesloten,
  jeugdGeslotenSchema,
  type JeugdHeropend,
  jeugdHeropendSchema,
} from '../bff/jeugdzaakeinde';

// De antwoorden op doorsturen, sluiten zonder besluit en weer openen bij Jeugd (`POST /api/jeugd/aanvragen/:id/doorsturen`, `/sluiten-zonder-besluit` en
// `/heropenen`, R-095 en R-096). Alleen synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = z.union([jeugdDoorgestuurdSchema, jeugdGeslotenSchema, jeugdHeropendSchema]);

export const jeugdDoorgestuurdMetBericht: JeugdDoorgestuurd = {
  id: 'JA-1',
  doorgestuurdOp: '2027-02-10',
  kanaal: 'portaal',
};

/** De ouder had op dat moment niet het gezag. */
export const jeugdDoorgestuurdZonderBericht: JeugdDoorgestuurd = { ...jeugdDoorgestuurdMetBericht, kanaal: null };

export const jeugdGeslotenMetBrief: JeugdGesloten = {
  id: 'JA-1',
  geslotenOp: '2027-02-17',
  reden: 'dubbel',
  kanaal: 'post',
};

export const jeugdGeslotenNaOverlijden: JeugdGesloten = { ...jeugdGeslotenMetBrief, reden: 'overleden', kanaal: null };

export const jeugdWeerOpen: JeugdHeropend = { id: 'JA-1', heropendOp: '2027-02-18' };
