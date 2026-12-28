import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import {
  BijstandBetalen,
  type Betalingenlijst,
  type BetalingInDeLijst,
  type Maandaansluiting,
} from '../../application/bijstand-betalen.js';
import { lees, leesId, metHttpFout } from './inkomen-verzoek.js';

const maandSchema = z.strictObject({
  maand: z
    .string()
    .regex(/^\d{4}-\d{2}$/)
    .transform((maand) => `${maand}-01`)
    .pipe(z.iso.date().transform(kalenderdatum))
    .optional(),
});
const vrijgaveSchema = z.strictObject({ rekening: z.int().min(1) });
const buitenomSchema = z.strictObject({
  betaaldOp: z.iso.date().transform(kalenderdatum),
  // Ruimer dan de grens van het domein: te lang geeft daar 422 met de reden.
  toelichting: z.string().trim().max(8000),
});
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
  betalingen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Betalingenlijst> {
    return metHttpFout(() => this.betalen.lijst(gebruiker));
  }

  /** Per dag en over de maand (`maand` als JJJJ-MM, anders deze maand): aantallen en totalen, zonder namen (F4). */
  @Get('aansluiting')
  @Rollen('uitkeringsadministrateur')
  aansluiting(@HuidigeGebruiker() gebruiker: Gebruiker, @Query() query: unknown): Promise<Maandaansluiting> {
    const { maand } = lees(maandSchema, query);
    return metHttpFout(() => this.betalen.aansluiting(gebruiker, maand));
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

  /** Een geweigerde betaling die niet te vervangen is, deed de gemeente op een andere manier (F8); anders 409. 422 als de toelichting of de dag niet kan. */
  @Post(':kenmerk/buiten-het-systeem-betaald')
  @HttpCode(200)
  @ToegangInUseCase()
  legBuitenHetSysteemBetaaldVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('kenmerk') kenmerk: unknown,
    @Body() body: unknown,
  ): Promise<BetalingInDeLijst> {
    const opdracht = leesId(kenmerk);
    const invoer = lees(buitenomSchema, body);
    return metHttpFout(() => this.betalen.legBuitenHetSysteemBetaaldVast(gebruiker, opdracht, invoer));
  }
}
