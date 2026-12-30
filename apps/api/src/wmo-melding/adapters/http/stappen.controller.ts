import { BadRequestException, Controller, ForbiddenException, Get, Inject, Param, Query } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type Stappenoverzicht, StappenBekijken, type ZakenInStap } from '../../application/stappen-bekijken.js';
import { GeenTeamleider } from '../../application/teamwerkvoorraad-bekijken.js';
import { STAPPEN } from '../../domain/stap.js';
import { alsHttpFout, leesMeldingId, leesPeildatum } from './werkvoorraad.controller.js';

const stapSchema = z.enum(STAPPEN);

/** Waar ligt het werk (R-083, ADR-0053): alleen voor de teamleider, en alleen de eigen teams. */
@Controller()
export class StappenController {
  constructor(@Inject(StappenBekijken) private readonly stappen: StappenBekijken) {}

  /** Per eigen team en per stap het aantal zaken en de langst wachtende; één auditregel per team. */
  @Get('teamwerkvoorraad/stappen')
  @Rollen('teamleider')
  async overzicht(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Stappenoverzicht> {
    const dag = leesPeildatum(peildatum);
    return this.#metWeigering(() => this.stappen.overzicht(gebruiker, dag));
  }

  /** De zaken in één stap, met een auditregel per zaak. Geen teamleider van dit team: 404 met een auditregel op het team. */
  @Get('teams/:team/stappen/:stap')
  @Rollen('teamleider')
  async zaken(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Param('stap') stap: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<ZakenInStap> {
    const teamId = leesMeldingId(team);
    const gekozen = stapSchema.safeParse(stap);
    if (!gekozen.success) throw new BadRequestException('Onbekende stap');
    const dag = leesPeildatum(peildatum);
    return this.#metWeigering(() => this.stappen.zaken(gebruiker, teamId, gekozen.data, dag));
  }

  async #metWeigering<T>(werk: () => Promise<T>): Promise<T> {
    try {
      return await werk();
    } catch (fout) {
      if (fout instanceof GeenTeamleider) throw new ForbiddenException();
      throw alsHttpFout(fout);
    }
  }
}
