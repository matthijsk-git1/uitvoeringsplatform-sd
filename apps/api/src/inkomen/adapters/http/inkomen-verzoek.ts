import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type HttpException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { InzendingAlOntvangen } from '../../../inzending/inzending.js';
import { GeenInwoner } from '../../../personen/application/inwoner.js';
import { InkomensaanvraagNietGevonden } from '../../application/aanvrager.js';
import { InkomensdocumentGeweigerd } from '../../application/inkomensdocument-toevoegen.js';
import { BijstandsaanvraagGeweigerd } from '../../application/bijstand-aanvragen.js';
import {
  DraagkrachtVeranderd,
  InkomensinvoerGeweigerd,
  InkomensstandPastNiet,
} from '../../application/inkomensfouten.js';
import { InstemmenPastNiet } from '../../application/bijstand-instemmen.js';
import { ToestemmingPastNiet } from '../../application/partnertoestemming-geven.js';
import { InkomensdossierNietTeSluiten } from '../../application/dossier-sluiten.js';
import { InkomensbesluitOnvolledig } from '../../application/bijstandsbesluit-voorbereiden.js';
import { GeenInkomensrol } from '../../application/inkomensmedewerker.js';
import { ToewijzenGeweigerd, ToewijzingVeranderd } from '../../application/inkomenswerk-verdelen.js';

// Wat elke route van Inkomen met een nummer en met een weigering doet, voor de inwoner en voor de medewerker.

const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

export function leesId(waarde: unknown): string {
  const id = idSchema.safeParse(waarde);
  if (!id.success) throw new BadRequestException('Ongeldig nummer');
  return id.data;
}

/** Zonder de waarde: die kan een bedrag of een kenmerk zijn (R-072). */
export function lees<T>(schema: z.ZodType<T>, body: unknown): T {
  const invoer = schema.safeParse(body);
  if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
  return invoer.data;
}

const metReden = (Soort: new (antwoord: object | string) => HttpException, fout: Error & { readonly reden: string }) =>
  new Soort({ ...(new Soort(fout.message).getResponse() as object), reden: fout.reden });

/** Bestaat niet en mag niet geven dezelfde 404, zonder reden en zonder gegevens. */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenInwoner || fout instanceof GeenInkomensrol) return new ForbiddenException();
  if (fout instanceof InkomensaanvraagNietGevonden) return new NotFoundException();
  if (fout instanceof DraagkrachtVeranderd) {
    const { draagkrachtNogOver, reden } = fout;
    return new ConflictException({ statusCode: 409, message: fout.message, reden, draagkrachtNogOver });
  }
  if (fout instanceof InkomensdossierNietTeSluiten) {
    const { openstaand, reden } = fout;
    return new ConflictException({ statusCode: 409, message: fout.message, reden, openstaand });
  }
  if (
    fout instanceof InzendingAlOntvangen ||
    fout instanceof ToewijzingVeranderd ||
    fout instanceof InkomensstandPastNiet ||
    fout instanceof InstemmenPastNiet ||
    fout instanceof ToestemmingPastNiet
  ) {
    return metReden(ConflictException, fout);
  }
  if (fout instanceof InkomensbesluitOnvolledig) {
    const { ontbreekt, reden } = fout;
    return new UnprocessableEntityException({ statusCode: 422, message: fout.message, reden, ontbreekt });
  }
  if (
    fout instanceof BijstandsaanvraagGeweigerd ||
    fout instanceof InkomensdocumentGeweigerd ||
    fout instanceof ToewijzenGeweigerd ||
    fout instanceof InkomensinvoerGeweigerd
  ) {
    return metReden(UnprocessableEntityException, fout);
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
