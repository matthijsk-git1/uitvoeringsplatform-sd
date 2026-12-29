import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import type { Beleidsgevolgen, Beleidswens } from '../../../inkomen/domain/beleid.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { BeleidBeheren, type Beleidsoverzicht, type Beleidstand } from '../../application/beleid-beheren.js';
import { lees, leesNummer, metHttpFout, redenSchema } from './http.js';

// De routes van het beleid voor bijzondere bijstand (R-080; ADR-0052, aanvulling 2026-12-29, deel 5). Alleen de rol `beheerder` (@Rollen). De beheerder
// stelt voor; goedkeuren gaat via `beheer/voorstellen`. Aan de grens alleen de vorm: of een waarde mag, toetst de use case (422). De gemeente komt uit
// het token.

const dagSchema = z.iso.date().transform(kalenderdatum);
const beleidSchema = z
  .object({
    vrijgesteldPercentage: z.int(),
    draagkrachtpercentage: z.int(),
    draagkrachtperiode: z.int(),
    drempelbedragToepassen: z.boolean(),
    eigenDrempelbedrag: z.int().nullable(),
    aanvraagtermijn: z.int().nullable(),
    bron: z.string().max(1000),
    ingangsdag: dagSchema,
    laatsteDag: dagSchema,
  })
  .strict() satisfies z.ZodType<Beleidswens>;
const voorstelSchema = z.object({ beleid: beleidSchema, versie: z.int().min(0), waarom: redenSchema }).strict();

@Controller('beheer/inrichting/beleid')
@Rollen('beheerder')
export class BeleidController {
  constructor(@Inject(BeleidBeheren) private readonly beleid: BeleidBeheren) {}

  /** Wat er geldt, wat er nog ingaat, het laatste voorstel en wat er veranderde. */
  @Get()
  bekijken(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<{ readonly beleid: Beleidsoverzicht | null }> {
    return metHttpFout(() => this.beleid.bekijken(gebruiker));
  }

  /** Oud naast nieuw, zonder iets voor te stellen. */
  @Post('voorstellen/gevolgen')
  @HttpCode(200)
  gevolgen(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Beleidsgevolgen> {
    const wens = lees(beleidSchema, body);
    return metHttpFout(() => this.beleid.gevolgen(gebruiker, wens));
  }

  /** Er verandert pas iets als een goedkeurder het goedkeurt. */
  @Post('voorstellen')
  stelVoor(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Beleidstand> {
    const voorstel = lees(voorstelSchema, body);
    return metHttpFout(() => this.beleid.stelVoor(gebruiker, voorstel));
  }

  /** Een open voorstel, ook dat van een collega. */
  @Post('voorstellen/:nummer/intrekken')
  @HttpCode(200)
  trekIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('nummer') nummer: unknown,
    @Body() body: unknown,
  ): Promise<Beleidstand> {
    const van = leesNummer(nummer);
    lees(z.object({}).strict(), body);
    return metHttpFout(() => this.beleid.trekVoorstelIn(gebruiker, van));
  }
}
