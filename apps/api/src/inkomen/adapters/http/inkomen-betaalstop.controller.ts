import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { BetalenHervatten, type BetalenStil } from '../../application/betalen-hervatten.js';
import { lees, leesId, metHttpFout } from './inkomen-verzoek.js';

/** Null als de aanvraag er niet meer is. */
const koppelSchema = z.strictObject({ zaaknummer: z.string().trim().min(1).max(64).nullable() });

/**
 * Na een herstel uit een back-up staat het betalen van bijzondere bijstand stil (R-069 van inkomen; ADR-0049). De uitkeringsadministrateur gaat de betalingen na
 * en zet het betalen weer aan. Lezen eist de rol (403). Verder beslist de use case, zodat elke weigering een auditregel heeft.
 */
@Controller('inkomen/betaalstop')
export class InkomenBetaalstopController {
  constructor(@Inject(BetalenHervatten) private readonly hervatten: BetalenHervatten) {}

  /** `stil` is null als het betalen gewoon loopt. */
  @Get()
  @Rollen('uitkeringsadministrateur')
  async betaalstop(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<{ stil: BetalenStil | null }> {
    return { stil: await metHttpFout(() => this.hervatten.inzien(gebruiker)) };
  }

  /** 409 als er niets na te gaan is, of als er intussen een ander herstel was. */
  @Post(':stop/betalingen/:kenmerk/nagegaan')
  @HttpCode(204)
  @ToegangInUseCase()
  gaNa(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('stop') stop: unknown,
    @Param('kenmerk') kenmerk: unknown,
  ): Promise<void> {
    const [bijStop, opdracht] = [leesId(stop), leesId(kenmerk)];
    return metHttpFout(() => this.hervatten.gaNa(gebruiker, bijStop, opdracht));
  }

  /** De aanvraag van een betaling die alleen het financiële systeem nog kende. 409 met de reden als het niet past. */
  @Post(':stop/gevonden/:kenmerk')
  @HttpCode(204)
  @ToegangInUseCase()
  koppel(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('stop') stop: unknown,
    @Param('kenmerk') kenmerk: unknown,
    @Body() body: unknown,
  ): Promise<void> {
    const [bijStop, betaling, { zaaknummer }] = [leesId(stop), leesId(kenmerk), lees(koppelSchema, body)];
    return metHttpFout(() => this.hervatten.koppel(gebruiker, bijStop, betaling, zaaknummer));
  }

  /** 409 met de reden zolang niet alles is gekoppeld, vergeleken en nagegaan. */
  @Post(':stop/hervatten')
  @HttpCode(204)
  @ToegangInUseCase()
  hervat(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('stop') stop: unknown): Promise<void> {
    const bijStop = leesId(stop);
    return metHttpFout(() => this.hervatten.hervat(gebruiker, bijStop));
  }
}
