import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  AfwezigheidBijhouden,
  type AfwezigheidVanConsulent,
  type AfwezigInTeam,
} from '../../application/afwezigheid-bijhouden.js';
import { alsHttpFout, leesMeldingId } from './werkvoorraad.controller.js';

// Alleen de vorm; of een datum bestaat en past, toetst de use case (422 met een auditregel). Een ander veld, zoals een reden, is een 400:
// waarom iemand afwezig is, mag nergens terechtkomen.
const tekst = z.string().max(64);
const vastlegSchema = z.strictObject({
  medewerker: tekst.optional(),
  van: tekst.optional(),
  totEnMet: tekst.nullable().optional(),
});
const einddatumSchema = z.strictObject({ totEnMet: tekst.nullable() });

function lees<T>(schema: z.ZodType<T>, waarde: unknown): T {
  const uitkomst = schema.safeParse(waarde ?? {});
  if (!uitkomst.success) throw new BadRequestException('Ongeldig verzoek');
  return uitkomst.data;
}

async function metHttpFout<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    throw alsHttpFout(fout);
  }
}

/**
 * Afwezigheid van de consulenten in een eigen team (R-009, AUD-069). Zonder de rol teamleider 403, zoals de teamwerkvoorraad (T6); geen
 * teamleider van dit team, iemand die er geen consulent is of een periode die er niet is 404, een invoerfout 422, beide met een auditregel.
 */
@Controller('teams/:team/afwezigheid')
@Rollen('teamleider')
export class AfwezigheidController {
  constructor(@Inject(AfwezigheidBijhouden) private readonly afwezigheid: AfwezigheidBijhouden) {}

  @Get()
  bekijk(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('team') team: unknown): Promise<AfwezigInTeam> {
    const teamId = leesMeldingId(team);
    return metHttpFout(() => this.afwezigheid.bekijk(gebruiker, teamId));
  }

  @Post()
  legVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<AfwezigheidVanConsulent> {
    const teamId = leesMeldingId(team);
    const invoer = lees(vastlegSchema, body);
    return metHttpFout(() => this.afwezigheid.legVast(gebruiker, teamId, invoer));
  }

  @Post(':id/einddatum')
  @HttpCode(200)
  zetEinddatum(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<AfwezigheidVanConsulent> {
    const teamId = leesMeldingId(team);
    const afwezigheidId = leesMeldingId(id);
    const { totEnMet } = lees(einddatumSchema, body);
    return metHttpFout(() => this.afwezigheid.zetEinddatum(gebruiker, teamId, afwezigheidId, totEnMet));
  }

  @Post(':id/verwijderen')
  @HttpCode(200)
  verwijder(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string }> {
    const teamId = leesMeldingId(team);
    const afwezigheidId = leesMeldingId(id);
    return metHttpFout(() => this.afwezigheid.verwijder(gebruiker, teamId, afwezigheidId));
  }
}
