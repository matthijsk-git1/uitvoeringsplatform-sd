import { Controller, Get, Inject } from '@nestjs/common';
import { HuidigeGebruiker, Rollen } from '../authenticatie/decorators.js';
import { type Gebruiker, MEDEWERKERSROLLEN } from '../authenticatie/token-controle.js';
import { InlogVastleggen } from './application/inlog-vastleggen.js';

/**
 * Wie ben ik: intern ID, gemeente en rollen uit het token. Geen namen of BSN, dus geen
 * raadpleging van persoonsgegevens: het antwoord zelf geeft geen auditregel [A]. De eerste inlog wel, zie hieronder.
 * Ook voor de inwoner: de BFF van het portaal controleert er de rol mee (ADR-0026); het BSN uit het token gaat niet mee terug. Ook voor de beheerder: zonder
 * dit antwoord weigert de BFF van de werkplek het inloggen (R-023, ADR-0035). En voor de goedkeurder (R-079).
 * Ook met alleen de rol toetser of besluitvormer (ADR-0037) of een rol van Jeugd (ADR-0042): elke rol uit de realms komt
 * hier door.
 *
 * De eerste keer dat een medewerker hier komt, staat voortaan vast dat er met dit account is ingelogd, met één auditregel van de
 * systeemactor `inloggen` (AUD-018, ADR-0027). Dat verandert niets aan het antwoord, ook niet als het vastleggen mislukt.
 */
@Controller('ik')
export class IkController {
  constructor(@Inject(InlogVastleggen) private readonly inlog: InlogVastleggen) {}

  @Get()
  @Rollen(...MEDEWERKERSROLLEN, 'inwoner', 'beheerder', 'goedkeurder')
  async ik(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Gebruiker> {
    await this.inlog.legVast(gebruiker);
    return { id: gebruiker.id, gemeente: gebruiker.gemeente, rollen: gebruiker.rollen };
  }
}
