import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  DubbelePersoonBeoordelen,
  RedenGeenDubbeleOngeldig,
  type VergelekenPersonen,
} from '../../application/dubbele-persoon-beoordelen.js';
import { MeldingNietGevonden } from '../../application/melding-inzien.js';
import { type Afgehandeld, OverdrachtAfhandelen, TaakAlAfgehandeld } from '../../application/overdracht-afhandelen.js';
import { type MijnTaken, TakenBekijken } from '../../application/taken-bekijken.js';
import { GeenConsulent } from '../../application/werkvoorraad-bekijken.js';
import { leesMeldingId } from './werkvoorraad.controller.js';

/** Welke redenen er zijn, zegt de use case (422); hier alleen de vorm en een grens. */
const geenDubbeleSchema = z.strictObject({ reden: z.string().max(100).optional() });

/**
 * Mijn taken (W7; ADR-0029, aanvulling 2026-12-05): de open taken van de meldingen die nu aan jou zijn toegewezen.
 * Alleen met de rol consulent; zonder die rol 403 zonder auditregel, zoals de werkvoorraad (B1). Geen ID in de URL:
 * welke taken volgt uit het token en de toewijzing in de database van de eigen gemeente.
 * Een taak `overdracht` afhandelen (R-010, besluit 6): een meldingroute, dus elke weigering 404 met een auditregel, ook
 * zonder rol consulent (`@ToegangInUseCase`, ADR-0020); 409 als de taak al is afgehandeld.
 * Een taak `mogelijke dubbele persoon` beoordelen (R-006, AUD-076): dezelfde weigeringen, en 422 met `reden` bij een ongeldige reden.
 */
@Controller()
export class TakenController {
  constructor(
    @Inject(TakenBekijken) private readonly taken: TakenBekijken,
    @Inject(OverdrachtAfhandelen) private readonly overdracht: OverdrachtAfhandelen,
    @Inject(DubbelePersoonBeoordelen) private readonly dubbele: DubbelePersoonBeoordelen,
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
    return bijDeTaak(this.overdracht.handelAf(gebruiker, leesMeldingId(id), leesMeldingId(taak)));
  }

  @Get('meldingen/:id/taken/:taak/vergelijking')
  @ToegangInUseCase()
  async vergelijk(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('taak') taak: unknown,
  ): Promise<VergelekenPersonen> {
    return bijDeTaak(this.dubbele.vergelijk(gebruiker, leesMeldingId(id), leesMeldingId(taak)));
  }

  @Post('meldingen/:id/taken/:taak/geen-dubbele')
  @HttpCode(200)
  @ToegangInUseCase()
  async geenDubbele(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('taak') taak: unknown,
    @Body() body: unknown,
  ): Promise<Afgehandeld> {
    const [melding, taakId] = [leesMeldingId(id), leesMeldingId(taak)];
    const invoer = geenDubbeleSchema.safeParse(body);
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    return bijDeTaak(this.dubbele.geenDubbele(gebruiker, melding, taakId, invoer.data.reden));
  }
}

/** Elke weigering op toegang is een 404 (ADR-0020). */
async function bijDeTaak<T>(werk: Promise<T>): Promise<T> {
  try {
    return await werk;
  } catch (fout) {
    if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
    if (fout instanceof TaakAlAfgehandeld) throw new ConflictException(fout.message);
    if (fout instanceof RedenGeenDubbeleOngeldig) {
      const antwoord = new UnprocessableEntityException(fout.message).getResponse() as object;
      throw new UnprocessableEntityException({ ...antwoord, reden: fout.reden });
    }
    throw fout;
  }
}
