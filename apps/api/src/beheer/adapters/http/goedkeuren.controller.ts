import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import type { Voorstelbeeld } from '../../application/voorstelbeeld.js';
import { type Voorstellen, VoorstellenGoedkeuren } from '../../application/voorstellen-goedkeuren.js';
import { lees, leesNummer, metHttpFout, redenSchema } from './http.js';

// De routes van de goedkeurder (R-079; ADR-0052, aanvulling 2026-12-29, deel 4). Alleen de rol `goedkeurder` (@Rollen): een beheerder zonder die rol krijgt
// 403, zonder auditregel. Goedkeuren neemt geen inhoud aan: wat er gebeurt, staat in het voorstel. De gemeente komt uit het token.

const afwijzingSchema = z.object({ reden: redenSchema }).strict();
const leegSchema = z.object({}).strict();

@Controller('beheer/voorstellen')
@Rollen('goedkeurder')
export class GoedkeurenController {
  constructor(@Inject(VoorstellenGoedkeuren) private readonly voorstellen: VoorstellenGoedkeuren) {}

  /** Wat op een oordeel wacht, met de gevolgen van nu, en wat er eerder was. */
  @Get()
  bekijken(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Voorstellen> {
    return metHttpFout(() => this.voorstellen.bekijken(gebruiker));
  }

  @Post(':nummer/goedkeuren')
  @HttpCode(200)
  keurGoed(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('nummer') nummer: unknown,
    @Body() body: unknown,
  ): Promise<Voorstelbeeld> {
    const van = leesNummer(nummer);
    lees(leegSchema, body);
    return metHttpFout(() => this.voorstellen.keurGoed(gebruiker, van));
  }

  @Post(':nummer/afwijzen')
  @HttpCode(200)
  wijsAf(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('nummer') nummer: unknown,
    @Body() body: unknown,
  ): Promise<Voorstelbeeld> {
    const van = leesNummer(nummer);
    const { reden } = lees(afwijzingSchema, body);
    return metHttpFout(() => this.voorstellen.wijsAf(gebruiker, van, reden));
  }
}
