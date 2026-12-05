import { Controller, ForbiddenException, Get, Inject } from '@nestjs/common';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type MijnTaken, TakenBekijken } from '../../application/taken-bekijken.js';
import { GeenConsulent } from '../../application/werkvoorraad-bekijken.js';

/**
 * Mijn taken (W7; ADR-0029, aanvulling 2026-12-05): de open taken van de meldingen die nu aan jou zijn toegewezen.
 * Alleen met de rol consulent; zonder die rol 403 zonder auditregel, zoals de werkvoorraad (B1). Geen ID in de URL:
 * welke taken volgt uit het token en de toewijzing in de database van de eigen gemeente.
 */
@Controller()
export class TakenController {
  constructor(@Inject(TakenBekijken) private readonly taken: TakenBekijken) {}

  @Get('taken')
  @Rollen('consulent')
  async bekijk(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<MijnTaken> {
    try {
      return await this.taken.voor(gebruiker);
    } catch (fout) {
      // De guard laat alleen een consulent door; de use case toetst rol en doel nog eens (R-005, B1).
      if (fout instanceof GeenConsulent) throw new ForbiddenException();
      throw fout;
    }
  }
}
