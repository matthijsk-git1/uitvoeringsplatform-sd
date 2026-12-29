import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { BeheerGeweigerd, GeenBeheerder, NietGevonden } from '../../application/beheerhandeling.js';

// Wat de routes van het beheer en van het goedkeuren delen: invoer lezen, en een weigering naar HTTP.

/** Invoer aan de grens (security.md): een vormfout is 400, zonder auditregel (ADR-0020, aanvulling 2026-11-13). */
export function lees<T>(schema: z.ZodType<T>, waarde: unknown, melding = 'Ongeldig verzoek'): T {
  const uitkomst = schema.safeParse(waarde ?? {});
  if (!uitkomst.success) throw new BadRequestException(melding);
  return uitkomst.data;
}

/** Weigeringen naar HTTP: 403 zonder rol, 404 onbekend, 422 met de reden als vaste waarde (ADR-0028); 409 als een ander eerder was (R-076). */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenBeheerder) return new ForbiddenException();
  if (fout instanceof NietGevonden) return new NotFoundException();
  if (fout instanceof BeheerGeweigerd) {
    const Fout = fout.reden === 'intussen gewijzigd' ? ConflictException : UnprocessableEntityException;
    return new Fout({ ...(new Fout(fout.message).getResponse() as object), reden: fout.reden });
  }
  return fout;
}

export async function metHttpFout<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    throw alsHttpFout(fout);
  }
}

// Het nummer van een voorstel (migratie 0123), uit het pad.
const nummerSchema = z
  .string()
  .regex(/^[1-9][0-9]{0,14}$/)
  .transform(Number);
/** Of de reden klopt, toetst de use case (422); hier alleen dat er niet te veel tekst binnenkomt. */
export const redenSchema = z.string().max(2000);
export const leesNummer = (waarde: unknown): number => lees(nummerSchema, waarde, 'Ongeldig nummer');
