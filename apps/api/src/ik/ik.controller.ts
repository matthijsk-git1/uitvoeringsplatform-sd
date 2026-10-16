import { Controller, Get } from '@nestjs/common';
import { HuidigeGebruiker, Rollen } from '../authenticatie/decorators.js';
import type { Gebruiker } from '../authenticatie/token-controle.js';

/**
 * Wie ben ik: intern ID, gemeente en rollen uit het token. Geen namen of BSN, dus geen
 * raadpleging van persoonsgegevens en geen auditregel [A].
 */
@Controller('ik')
export class IkController {
  @Get()
  @Rollen('consulent', 'teamleider')
  ik(@HuidigeGebruiker() gebruiker: Gebruiker): Gebruiker {
    return { id: gebruiker.id, gemeente: gebruiker.gemeente, rollen: gebruiker.rollen };
  }
}
