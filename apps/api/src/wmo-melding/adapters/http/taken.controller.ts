import {
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { MeldingNietGevonden } from '../../application/melding-inzien.js';
import { type Afgehandeld, OverdrachtAfhandelen, TaakAlAfgehandeld } from '../../application/overdracht-afhandelen.js';
import { type MijnTaken, TakenBekijken } from '../../application/taken-bekijken.js';
import { GeenConsulent } from '../../application/werkvoorraad-bekijken.js';
import { leesMeldingId } from './werkvoorraad.controller.js';

/**
 * Mijn taken (W7; ADR-0029, aanvulling 2026-12-05): de open taken van de meldingen die nu aan jou zijn toegewezen.
 * Alleen met de rol consulent; zonder die rol 403 zonder auditregel, zoals de werkvoorraad (B1). Geen ID in de URL:
 * welke taken volgt uit het token en de toewijzing in de database van de eigen gemeente.
 * Een taak `overdracht` afhandelen (R-010, besluit 6): een meldingroute, dus elke weigering 404 met een auditregel, ook
 * zonder rol consulent (`@ToegangInUseCase`, ADR-0020); 409 als de taak al is afgehandeld.
 */
@Controller()
export class TakenController {
  constructor(
    @Inject(TakenBekijken) private readonly taken: TakenBekijken,
    @Inject(OverdrachtAfhandelen) private readonly overdracht: OverdrachtAfhandelen,
  ) {}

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

  @Post('meldingen/:id/taken/:taak/afhandelen')
  @HttpCode(200)
  @ToegangInUseCase()
  async handelAf(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('taak') taak: unknown,
  ): Promise<Afgehandeld> {
    const melding = leesMeldingId(id);
    const taakId = leesMeldingId(taak);
    try {
      return await this.overdracht.handelAf(gebruiker, melding, taakId);
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      if (fout instanceof TaakAlAfgehandeld) throw new ConflictException(fout.message);
      throw fout;
    }
  }
}
