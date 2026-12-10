import { Controller, Get } from '@nestjs/common';
import { HuidigeGebruiker, Rollen } from '../authenticatie/decorators.js';
import type { Gebruiker } from '../authenticatie/token-controle.js';

/**
 * Wie ben ik: intern ID, gemeente en rollen uit het token. Geen namen of BSN, dus geen
 * raadpleging van persoonsgegevens en geen auditregel [A]. Ook voor de inwoner: de BFF van het
 * portaal controleert er de rol mee (ADR-0026); het BSN uit het token gaat niet mee terug. Ook voor de beheerder: zonder
 * dit antwoord weigert de BFF van de werkplek het inloggen (R-023, ADR-0035).
 * Ook met alleen de rol toetser of besluitvormer (ADR-0037): elke rol uit de realms komt hier door.
 */
@Controller('ik')
export class IkController {
  @Get()
  @Rollen('consulent', 'teamleider', 'toetser', 'besluitvormer', 'inwoner', 'beheerder')
  ik(@HuidigeGebruiker() gebruiker: Gebruiker): Gebruiker {
    return { id: gebruiker.id, gemeente: gebruiker.gemeente, rollen: gebruiker.rollen };
  }
}
