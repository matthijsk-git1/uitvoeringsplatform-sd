import { Controller, ForbiddenException, Get, Inject } from '@nestjs/common';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type MijnTeams, MijnTeamsBekijken } from '../../application/mijn-teams-bekijken.js';
import { GeenTeamleider } from '../../application/teamwerkvoorraad-bekijken.js';

/**
 * De eigen teams met hun consulenten (ADR-0034), voor de keuzelijst bij herverdelen en overdragen. Alleen met de rol
 * teamleider; zonder die rol 403 zonder auditregel (T6). Geen team-ID in de URL: welke teams volgt uit het token en
 * de database van de eigen gemeente, zoals bij de teamwerkvoorraad (T5).
 */
@Controller()
export class MijnTeamsController {
  constructor(@Inject(MijnTeamsBekijken) private readonly mijnTeams: MijnTeamsBekijken) {}

  @Get('mijn-teams')
  @Rollen('teamleider')
  async bekijk(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<MijnTeams> {
    try {
      return await this.mijnTeams.voor(gebruiker);
    } catch (fout) {
      if (fout instanceof GeenTeamleider) throw new ForbiddenException();
      throw fout;
    }
  }
}
