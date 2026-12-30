import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import { type Gebruiker, MEDEWERKERSROLLEN } from '../../../authenticatie/token-controle.js';
import { GebruikTellen } from '../../application/gebruik-tellen.js';

// Tellen of schermen en formulieren gebruikt worden (R-087, ADR-0054). Vaste velden en geen andere: er is geen plek voor een zaak, een persoon of een
// tijdstip. Of een naam op de gesloten lijst staat, toetst de regel; wat er niet op staat, telt niet mee.

const naam = z.string().min(1).max(100);
const gebeurtenisSchema = z.discriminatedUnion('soort', [
  z.strictObject({ soort: z.literal('geopend'), scherm: naam }),
  z.strictObject({ soort: z.literal(['begonnen', 'opgeslagen']), formulier: naam }),
  z.strictObject({ soort: z.literal(['gestopt', 'tegengehouden']), formulier: naam, bij: naam }),
]);

@Controller('gebruik')
@Rollen(...MEDEWERKERSROLLEN)
export class GebruikController {
  constructor(@Inject(GebruikTellen) private readonly tellen: GebruikTellen) {}

  @Get()
  stand(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<{ readonly tellen: boolean }> {
    return this.tellen.stand(gebruiker);
  }

  /** Altijd 204, ook als er niets telde. */
  @Post()
  @HttpCode(204)
  async tel(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<void> {
    const gebeurtenis = gebeurtenisSchema.safeParse(body);
    if (!gebeurtenis.success) throw new BadRequestException('Ongeldig verzoek');
    await this.tellen.tel(gebruiker, gebeurtenis.data);
  }
}
