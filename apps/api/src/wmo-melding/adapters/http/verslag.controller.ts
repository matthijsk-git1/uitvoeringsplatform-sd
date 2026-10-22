import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { ConceptBijwerken, ConceptInzien, type ConceptVoorDeConsulent } from '../../application/verslag-opstellen.js';
import { VerslagVerstrekken, type Verstrekt } from '../../application/verslag-verstrekken.js';
import { alsHttpFout, leesMeldingId } from './werkvoorraad.controller.js';

// Het concept van het verslag voor de consulent (R-012; ADR-0028). Zod controleert alleen de vorm; of de
// onderwerpen kloppen, toetst de use case, zodat een invoerfout 422 met een auditregel geeft en geen 400
// zonder (besluiten-briefing-c.md punt 9). De grenzen hier zijn ruimer dan die van het domein.
const onderwerpSchema = z
  .object({
    letter: z.string().max(8),
    inhoud: z.string().max(20_000).optional(),
    nietVanToepassing: z
      .object({ reden: z.string().max(2_000) })
      .strict()
      .optional(),
    herkomst: z.string().max(400).optional(),
  })
  .strict();
const conceptSchema = z.object({ onderwerpen: z.array(onderwerpSchema).max(20) }).strict();

/** Alleen de consulent aan wie de melding is toegewezen; elke weigering is 404 met een auditregel (ADR-0020). */
@Controller()
export class VerslagController {
  constructor(
    @Inject(ConceptInzien) private readonly conceptInzien: ConceptInzien,
    @Inject(ConceptBijwerken) private readonly conceptBijwerken: ConceptBijwerken,
    @Inject(VerslagVerstrekken) private readonly verstrekken: VerslagVerstrekken,
  ) {}

  @Get('meldingen/:id/verslag')
  @ToegangInUseCase()
  async concept(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<ConceptVoorDeConsulent> {
    const meldingId = leesMeldingId(id);
    try {
      return await this.conceptInzien.inzien(gebruiker, meldingId);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  @Put('meldingen/:id/verslag')
  @ToegangInUseCase()
  async bijwerken(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<ConceptVoorDeConsulent> {
    const meldingId = leesMeldingId(id);
    const invoer = conceptSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    try {
      return await this.conceptBijwerken.bijwerken(gebruiker, meldingId, invoer.data.onderwerpen);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Verstrekken aan de cliënt in het portaal (R-014): 404 zonder toegang; 422 zonder verslag, met een
   * leeg onderwerp of zonder instemming met het portaal; 409 als het al verstrekt is.
   */
  @Post('meldingen/:id/verslag/verstrekken')
  @HttpCode(200)
  @ToegangInUseCase()
  async verstrek(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Verstrekt> {
    const meldingId = leesMeldingId(id);
    try {
      return await this.verstrekken.verstrekken(gebruiker, meldingId);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
