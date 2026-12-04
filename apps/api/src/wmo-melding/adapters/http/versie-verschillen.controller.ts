import { BadRequestException, Controller, Get, Inject, Param } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type VerschillenTussenVersies, VersieVerschillenInzien } from '../../application/versie-verschillen.js';
import { alsHttpFout, leesMeldingId } from './werkvoorraad.controller.js';

// Wat er veranderde tussen een versie van het verslag en de versie ervoor (R-017 [P]; #273, B10). Zod controleert
// alleen de vorm van het versienummer (een positief geheel getal); of de versie er is en een vorige heeft, toetst de
// use case, zodat dat 404 met een auditregel is en geen 400 zonder.
const versieSchema = z.coerce.number().int().min(1).max(9_999);

/** Alleen de consulent aan wie de melding is toegewezen; elke weigering is 404 met een auditregel (ADR-0020). */
@Controller()
export class VersieVerschillenController {
  constructor(@Inject(VersieVerschillenInzien) private readonly verschillen: VersieVerschillenInzien) {}

  @Get('meldingen/:id/verslag/versies/:versie/verschillen')
  @ToegangInUseCase()
  async inzien(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('versie') versie: unknown,
  ): Promise<VerschillenTussenVersies> {
    const meldingId = leesMeldingId(id);
    const nummer = typeof versie === 'string' && /^\d{1,4}$/.test(versie) ? versieSchema.safeParse(versie) : undefined;
    if (!nummer?.success) throw new BadRequestException('Ongeldig versienummer');
    try {
      return await this.verschillen.inzien(gebruiker, meldingId, nummer.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
