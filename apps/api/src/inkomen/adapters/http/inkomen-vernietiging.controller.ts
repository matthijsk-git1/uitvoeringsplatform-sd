import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { type DossierOpDeLijst, InkomensVernietigingslijst } from '../../application/vernietigingslijst.js';
import { lees, leesId, metHttpFout } from './inkomen-verzoek.js';

/** Zonder de verklaring geeft de use case 422, met een auditregel. */
const akkoordSchema = z.strictObject({ geenBezwaar: z.boolean().default(false) });
// Alleen de vorm; of de reden en de einddatum kloppen, toetst de use case (422 met de reden).
const uitzonderSchema = z.strictObject({
  reden: z.string().max(2000).optional(),
  einddatum: z.iso.date().transform(kalenderdatum).optional(),
});

/** De vernietigingslijst van Inkomen (R-073; ADR-0041). Vernietigen kan hier niet: dat doet een commando van het beheer. */
@Controller('inkomen/vernietigingslijst')
export class InkomenVernietigingController {
  constructor(@Inject(InkomensVernietigingslijst) private readonly lijst: InkomensVernietigingslijst) {}

  @Get()
  @Rollen('inkomensteamleider')
  bekijk(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<readonly DossierOpDeLijst[]> {
    return metHttpFout(() => this.lijst.bekijk(gebruiker));
  }

  @Post(':id/akkoord')
  @HttpCode(200)
  @ToegangInUseCase()
  geefAkkoord(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<DossierOpDeLijst> {
    const aanvraag = leesId(id);
    const { geenBezwaar } = lees(akkoordSchema, body);
    return metHttpFout(() => this.lijst.geefAkkoord(gebruiker, aanvraag, geenBezwaar));
  }

  @Post(':id/uitzonderen')
  @HttpCode(200)
  @ToegangInUseCase()
  zonderUit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly uitgezonderdTotEnMet: Kalenderdatum }> {
    const aanvraag = leesId(id);
    const uitzondering = lees(uitzonderSchema, body);
    return metHttpFout(() => this.lijst.zonderUit(gebruiker, aanvraag, uitzondering));
  }
}
