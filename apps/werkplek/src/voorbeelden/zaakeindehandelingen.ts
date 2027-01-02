import { z } from 'zod';
import {
  type Doorgestuurd,
  doorgestuurdSchema,
  type Gesloten,
  geslotenSchema,
  type Heropend,
  heropendSchema,
} from '../bff/zaakeinde';

// De antwoorden op doorsturen, sluiten en weer openen (`POST /api/meldingen/:id/doorsturen`, `/sluiten` en `/heropenen`, R-091 en R-092). Alleen
// synthetisch. Elke andere export dan `schema` is een voorbeeld.

export const schema = z.union([doorgestuurdSchema, geslotenSchema, heropendSchema]);

export const doorgestuurdMetBericht: Doorgestuurd = {
  melding: 'M-2',
  doorgestuurdOp: '2026-11-19',
  kanaal: 'portaal',
};

export const geslotenMetBrief: Gesloten = {
  melding: 'M-2',
  reden: 'geen aanvraag gedaan',
  geslotenOp: '2026-12-28',
  kanaal: 'post',
};

export const geslotenNaOverlijden: Gesloten = { ...geslotenMetBrief, reden: 'overleden', kanaal: null };

export const weerOpen: Heropend = { melding: 'M-2', heropendOp: '2026-12-29' };
