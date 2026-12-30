import { Controller, ForbiddenException, Get, Inject } from '@nestjs/common';
import { alsInwoner } from '../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen } from '../authenticatie/decorators.js';
import type { Gebruiker } from '../authenticatie/token-controle.js';
import { GeenInwoner } from '../personen/application/inwoner.js';
import { RaadplegingenBekijken } from './application/raadplegingen-bekijken.js';
import type { Raadpleging } from './domain/raadpleging.js';

@Controller('portaal/raadplegingen')
export class RaadplegingenController {
  constructor(@Inject(RaadplegingenBekijken) private readonly raadplegingen: RaadplegingenBekijken) {}

  /**
   * Wie zag mijn gegevens (R-024, ADR-0036): de raadplegingen van de eigen gegevens, per dag samengevat, zonder naam, ID, team of
   * tijdstip; per domein één auditregel per opvraging.
   */
  @Get()
  @Rollen('inwoner')
  async eigenRaadplegingen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Raadpleging[]> {
    try {
      return await this.raadplegingen.bekijk(alsInwoner(gebruiker));
    } catch (fout) {
      if (fout instanceof GeenInwoner) throw new ForbiddenException();
      throw fout;
    }
  }
}
