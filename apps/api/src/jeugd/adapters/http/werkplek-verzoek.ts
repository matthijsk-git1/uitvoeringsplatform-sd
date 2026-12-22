import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { JeugdbesluitOnvolledig } from '../../application/besluitstukken.js';
import { DossierNietTeSluiten } from '../../application/dossier-sluiten.js';
import { JeugdinvoerGeweigerd, JeugdstandPastNiet } from '../../application/eigen-aanvraag.js';
import { GeenJeugdrol, JeugdaanvraagNietGevonden } from '../../application/jeugdmedewerker.js';
import { JeugdtoewijzingVeranderd, ToewijzenGeweigerd } from '../../application/jeugdwerk-verdelen.js';

// Wat elke route van Jeugd in de werkplek met een verzoek en met een weigering doet.

const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
/** De vorm van het verzoek; wat er inhoudelijk niet klopt, zegt de use case met een reden (422). */
export function lees<T>(schema: z.ZodType<T>, body: unknown): T {
  const invoer = schema.safeParse(body);
  if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
  return invoer.data;
}

export function leesId(waarde: unknown): string {
  const id = idSchema.safeParse(waarde);
  if (!id.success) throw new BadRequestException('Ongeldig nummer');
  return id.data;
}

const metReden = (fout: ConflictException | UnprocessableEntityException, reden: string): object => ({
  ...(fout.getResponse() as object),
  reden,
});

/** Mag niet en bestaat niet geven dezelfde 404 (V-J21); zonder reden en zonder gegevens. */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenJeugdrol) return new ForbiddenException();
  if (fout instanceof JeugdaanvraagNietGevonden) return new NotFoundException();
  if (fout instanceof DossierNietTeSluiten) {
    const antwoord = metReden(new ConflictException(fout.message), fout.reden);
    return new ConflictException({ ...antwoord, openstaand: fout.openstaand });
  }
  if (fout instanceof JeugdtoewijzingVeranderd || fout instanceof JeugdstandPastNiet) {
    return new ConflictException(metReden(new ConflictException(fout.message), fout.reden));
  }
  if (fout instanceof JeugdbesluitOnvolledig) {
    const antwoord = metReden(new UnprocessableEntityException(fout.message), fout.reden);
    return new UnprocessableEntityException({ ...antwoord, ontbreekt: fout.ontbreekt });
  }
  if (fout instanceof ToewijzenGeweigerd || fout instanceof JeugdinvoerGeweigerd) {
    return new UnprocessableEntityException(metReden(new UnprocessableEntityException(fout.message), fout.reden));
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
