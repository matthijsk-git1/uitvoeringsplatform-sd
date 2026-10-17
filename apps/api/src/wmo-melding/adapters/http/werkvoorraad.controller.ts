import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { MeldingInzien, MeldingNietGevonden } from '../../application/melding-inzien.js';
import { MeldingOppakken, type Opgepakt, OppakkenNietMogelijk } from '../../application/melding-oppakken.js';
import {
  GeenTeamleider,
  type Teamwerkvoorraad,
  TeamwerkvoorraadBekijken,
} from '../../application/teamwerkvoorraad-bekijken.js';
import { type Werkvoorraad, WerkvoorraadBekijken } from '../../application/werkvoorraad-bekijken.js';
import type { WerkvoorraadRegel } from '../../application/werkvoorraad-regel.js';
import { type Kalenderdatum, kalenderdatum } from '../../domain/kalenderdatum.js';

// Invoer aan de grens altijd met Zod (security.md).
const peildatumSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();
const meldingIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

function leesMeldingId(waarde: unknown): string {
  const uitkomst = meldingIdSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException('Ongeldig melding-ID');
  return uitkomst.data;
}

function leesPeildatum(waarde: unknown): Kalenderdatum | undefined {
  const uitkomst = peildatumSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException('Ongeldige peildatum');
  if (uitkomst.data === undefined) return undefined;
  try {
    return kalenderdatum(uitkomst.data);
  } catch {
    throw new BadRequestException('Ongeldige peildatum');
  }
}

/**
 * Werkvoorraad, melding inzien en oppakken (ADR-0015, ADR-0020, R-004): alleen consulenten, toegang
 * via de toewijzing. Teamwerkvoorraad: alleen teamleiders, per team (ADR-0020).
 */
@Controller()
export class WerkvoorraadController {
  constructor(
    @Inject(WerkvoorraadBekijken) private readonly werkvoorraad: WerkvoorraadBekijken,
    @Inject(MeldingInzien) private readonly melding: MeldingInzien,
    @Inject(MeldingOppakken) private readonly oppakken: MeldingOppakken,
    @Inject(TeamwerkvoorraadBekijken) private readonly teamwerkvoorraad: TeamwerkvoorraadBekijken,
  ) {}

  @Get('werkvoorraad')
  @Rollen('consulent')
  async bekijk(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Werkvoorraad> {
    return this.werkvoorraad.voor(gebruiker, leesPeildatum(peildatum));
  }

  /**
   * De teamwerkvoorraad (ADR-0020): alleen met de rol teamleider, en dan alleen de teams waarvan je
   * teamleider bent. Geen team-ID in de URL; welke teams volgt uit het token en de database.
   */
  @Get('teamwerkvoorraad')
  @Rollen('teamleider')
  async bekijkTeam(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Teamwerkvoorraad> {
    try {
      return await this.teamwerkvoorraad.voor(gebruiker, leesPeildatum(peildatum));
    } catch (fout) {
      if (fout instanceof GeenTeamleider) throw new ForbiddenException();
      throw fout;
    }
  }

  /** De use case controleert rol en toewijzing; elke weigering is 404 met een auditregel (ADR-0020). */
  @Get('meldingen/:id')
  @ToegangInUseCase()
  async inzien(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<WerkvoorraadRegel> {
    const meldingId = leesMeldingId(id);
    try {
      return await this.melding.inzien(gebruiker, meldingId, leesPeildatum(peildatum));
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      throw fout;
    }
  }

  /**
   * 404 zonder rol consulent of zonder toewijzing (ADR-0015, ADR-0020); 409 als de melding niet
   * meer kan worden opgepakt.
   */
  @Post('meldingen/:id/oppakken')
  @HttpCode(200)
  @ToegangInUseCase()
  async pakOp(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Opgepakt> {
    const meldingId = leesMeldingId(id);
    try {
      return await this.oppakken.pakOp(gebruiker, meldingId);
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      if (fout instanceof OppakkenNietMogelijk) throw new ConflictException(fout.message);
      throw fout;
    }
  }
}
