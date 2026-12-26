import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { BijstandBetalen, type BetalingInDeLijst } from '../../application/bijstand-betalen.js';
import { lees, leesId, metHttpFout } from './inkomen-verzoek.js';

const vrijgaveSchema = z.strictObject({ rekening: z.int().min(1) });
const opnieuwSchema = z.strictObject({ poging: z.int().min(1) });

/**
 * Bijzondere bijstand betalen (R-069 van inkomen; ADR-0049), voor de uitkeringsadministrateur. De lijst eist de rol (403). Op één opdracht beslist de use
 * case, zodat elke weigering een 404 met een auditregel is.
 */
@Controller('inkomen/betalingen')
export class InkomenBetalingenController {
  constructor(@Inject(BijstandBetalen) private readonly betalen: BijstandBetalen) {}

  @Get()
  @Rollen('uitkeringsadministrateur')
  betalingen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<BetalingInDeLijst[]> {
    return metHttpFout(() => this.betalen.lijst(gebruiker));
  }

  /** Met het volgnummer van de `rekening` op het scherm; 409 als er intussen iets veranderde, 422 in een eigen zaak. */
  @Post(':kenmerk/vrijgeven')
  @HttpCode(200)
  @ToegangInUseCase()
  geefVrij(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('kenmerk') kenmerk: unknown,
    @Body() body: unknown,
  ): Promise<BetalingInDeLijst> {
    const opdracht = leesId(kenmerk);
    const { rekening } = lees(vrijgaveSchema, body);
    return metHttpFout(() => this.betalen.geefVrij(gebruiker, opdracht, rekening));
  }

  /** Alleen als het financiële systeem de opdracht niet kent, op zijn vroegst een werkdag na `poging`; anders 409. */
  @Post(':kenmerk/opnieuw-aanbieden')
  @HttpCode(200)
  @ToegangInUseCase()
  biedOpnieuwAan(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('kenmerk') kenmerk: unknown,
    @Body() body: unknown,
  ): Promise<BetalingInDeLijst> {
    const opdracht = leesId(kenmerk);
    const { poging } = lees(opnieuwSchema, body);
    return metHttpFout(() => this.betalen.biedOpnieuwAan(gebruiker, opdracht, poging));
  }
}
