import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  type JeugdaanvraagToegewezen,
  type JeugdteamMetWerk,
  JeugdtoewijzingVeranderd,
  JeugdwerkVerdelen,
  ToewijzenGeweigerd,
} from '../../application/jeugdwerk-verdelen.js';
import {
  GeenJeugdrol,
  JeugdaanvraagNietGevonden,
  type JeugdwerkRegel,
  type JeugdzaakVoorDeConsulent,
  JeugdzakenBehandelen,
} from '../../application/jeugdzaken-behandelen.js';
import type { Jeugdstand } from '../../domain/toewijzen.js';

const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const toewijsSchema = z.strictObject({
  van: z.string().min(1).max(64).nullable(),
  // De inhoud toetst de use case (422 met de reden), ook of er iemand is gekozen; hier alleen een grens aan de grootte.
  naar: z.string().trim().max(64).default(''),
  reden: z.string().max(100).optional(),
  toelichting: z.string().max(2000).optional(),
});

function leesId(waarde: unknown): string {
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
  if (fout instanceof JeugdtoewijzingVeranderd) {
    return new ConflictException(metReden(new ConflictException(fout.message), fout.reden));
  }
  if (fout instanceof ToewijzenGeweigerd) {
    return new UnprocessableEntityException(metReden(new UnprocessableEntityException(fout.message), fout.reden));
  }
  return fout;
}

/**
 * Jeugd in de werkplek (R-041 in docs/context/jeugd/regels.md; ADR-0042). De lijsten eisen de rol (403). Op één aanvraag
 * beslist de use case, zodat elke weigering een 404 met een auditregel is, ook voor wie alleen een rol van de Wmo heeft.
 */
@Controller('jeugd')
export class JeugdWerkplekController {
  constructor(
    @Inject(JeugdzakenBehandelen) private readonly zaken: JeugdzakenBehandelen,
    @Inject(JeugdwerkVerdelen) private readonly werk: JeugdwerkVerdelen,
  ) {}

  @Get('werkvoorraad')
  @Rollen('jeugdconsulent')
  werkvoorraad(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<JeugdwerkRegel[]> {
    return this.#metHttpFout(() => this.zaken.werkvoorraad(gebruiker));
  }

  @Get('teams')
  @Rollen('jeugdteamleider')
  teams(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<JeugdteamMetWerk[]> {
    return this.#metHttpFout(() => this.werk.teams(gebruiker));
  }

  @Get('aanvragen/:id')
  @ToegangInUseCase()
  aanvraag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<JeugdzaakVoorDeConsulent> {
    const aanvraag = leesId(id);
    return this.#metHttpFout(() => this.zaken.inzien(gebruiker, aanvraag));
  }

  @Post('aanvragen/:id/oppakken')
  @HttpCode(200)
  @ToegangInUseCase()
  pakOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly stand: Jeugdstand }> {
    const aanvraag = leesId(id);
    return this.#metHttpFout(() => this.zaken.pakOp(gebruiker, aanvraag));
  }

  /** Voor het eerst toewijzen, of herverdelen met een reden; 409 als de aanvraag intussen bij een ander ligt. */
  @Post('aanvragen/:id/toewijzen')
  @HttpCode(200)
  @ToegangInUseCase()
  wijsToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdaanvraagToegewezen> {
    const aanvraag = leesId(id);
    const invoer = toewijsSchema.safeParse(body);
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    return this.#metHttpFout(() => this.werk.wijsToe(gebruiker, aanvraag, invoer.data));
  }

  async #metHttpFout<T>(werk: () => Promise<T>): Promise<T> {
    try {
      return await werk();
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
