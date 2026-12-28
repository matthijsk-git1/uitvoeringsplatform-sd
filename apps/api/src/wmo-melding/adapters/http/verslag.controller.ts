import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  CorrectieNietOvernemen,
  CorrectieVerwerken,
  type NietOvergenomen,
  type Verwerkt,
} from '../../application/correctie-afhandelen.js';
import { ConceptVeranderd } from '../../application/concept-veranderd.js';
import { ConceptBijwerken, ConceptInzien, type ConceptVoorDeConsulent } from '../../application/verslag-opstellen.js';
import { VerslagVerstrekken, type Verstrekt } from '../../application/verslag-verstrekken.js';
import type { MetZaakkop } from '../../application/zaakkop.js';
import { alsHttpFout, leesMeldingId, leesPeildatum } from './werkvoorraad.controller.js';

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
const opslaanSchema = conceptSchema.extend({ conceptversie: z.number().int().positive().nullable() });
// Besluit B5 (#257; ADR-0028, aanvulling 2026-12-04): het `bijgewerkt` van het concept zoals de consulent het zag,
// of null als er toen nog niets was opgeslagen. Verplicht; of het klopt, toetst de use case (409 met een auditregel).
const bijgewerktSchema = z.string().max(40).nullable();
const verstrekkenSchema = z.object({ bijgewerkt: bijgewerktSchema }).strict();
const verwerkenSchema = conceptSchema.extend({ bijgewerkt: bijgewerktSchema }).strict();

/**
 * Als `alsHttpFout`, en een concept dat intussen is opgeslagen als 409 met de reden als veld, zodat het scherm het
 * onderscheidt van al verstrekt of al afgehandeld (ADR-0028, aanvulling 2026-12-04).
 */
function alsVerslagFout(fout: unknown): unknown {
  if (fout instanceof ConceptVeranderd) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  return alsHttpFout(fout);
}
// Alleen de vorm; leeg of te lang toetst de use case (422 met een auditregel, R-017).
const uitlegSchema = z.object({ uitleg: z.string().max(4_000).optional() }).strict();

/** Alleen de consulent aan wie de melding is toegewezen; elke weigering is 404 met een auditregel (ADR-0020). */
@Controller()
export class VerslagController {
  constructor(
    @Inject(ConceptInzien) private readonly conceptInzien: ConceptInzien,
    @Inject(ConceptBijwerken) private readonly conceptBijwerken: ConceptBijwerken,
    @Inject(VerslagVerstrekken) private readonly verstrekken: VerslagVerstrekken,
    @Inject(CorrectieVerwerken) private readonly verwerken: CorrectieVerwerken,
    @Inject(CorrectieNietOvernemen) private readonly nietOvernemen: CorrectieNietOvernemen,
  ) {}

  @Get('meldingen/:id/verslag')
  @ToegangInUseCase()
  async concept(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<ConceptVoorDeConsulent & MetZaakkop> {
    const meldingId = leesMeldingId(id);
    const dag = leesPeildatum(peildatum);
    try {
      return await this.conceptInzien.inzien(gebruiker, meldingId, dag);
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
    const invoer = opslaanSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    try {
      return await this.conceptBijwerken.bijwerken(
        gebruiker,
        meldingId,
        invoer.data.onderwerpen,
        invoer.data.conceptversie,
      );
    } catch (fout) {
      throw alsVerslagFout(fout);
    }
  }

  /**
   * Verstrekken aan de cliënt in het portaal (R-014): 404 zonder toegang; 422 zonder verslag, met een
   * leeg onderwerp of zonder instemming met het portaal; 409 als het al verstrekt is. De 422 noemt naast
   * `message` de `reden` en bij een leeg onderwerp de lege letters in `leeg` (ADR-0028, aanvulling 2026-11-14).
   * De body noemt `bijgewerkt`; is het concept daarna opgeslagen, dan 409 met de reden `concept veranderd`
   * (aanvulling 2026-12-04).
   */
  @Post('meldingen/:id/verslag/verstrekken')
  @HttpCode(200)
  @ToegangInUseCase()
  async verstrek(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Verstrekt> {
    const meldingId = leesMeldingId(id);
    const invoer = verstrekkenSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    try {
      return await this.verstrekken.verstrekken(gebruiker, meldingId, invoer.data.bijgewerkt);
    } catch (fout) {
      throw alsVerslagFout(fout);
    }
  }

  /**
   * Een correctieverzoek verwerken (R-017, GC-059): de onderwerpen worden een nieuwe versie, verstrekt aan
   * de cliënt. 404 zonder toegang of bij een onbekend verzoek; 409 als het al is afgehandeld; 422 bij een
   * onvolledig verslag, zonder wijziging of zonder instemming met het portaal, met `reden` en zo nodig `leeg`
   * zoals bij verstrekken. 409 met de reden `concept veranderd` als het concept is opgeslagen na `bijgewerkt`.
   */
  @Post('meldingen/:id/verslag/correcties/:correctie/verwerken')
  @HttpCode(200)
  @ToegangInUseCase()
  async verwerk(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('correctie') correctie: unknown,
    @Body() body: unknown,
  ): Promise<Verwerkt> {
    const meldingId = leesMeldingId(id);
    const correctieId = leesMeldingId(correctie);
    const invoer = verwerkenSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    try {
      return await this.verwerken.verwerken(
        gebruiker,
        meldingId,
        correctieId,
        invoer.data.onderwerpen,
        invoer.data.bijgewerkt,
      );
    } catch (fout) {
      throw alsVerslagFout(fout);
    }
  }

  /** Een correctieverzoek niet overnemen, met uitleg (R-017, GC-060): 404, 409 of 422 zoals bij verwerken. */
  @Post('meldingen/:id/verslag/correcties/:correctie/niet-overnemen')
  @HttpCode(200)
  @ToegangInUseCase()
  async neemNietOver(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('correctie') correctie: unknown,
    @Body() body: unknown,
  ): Promise<NietOvergenomen> {
    const meldingId = leesMeldingId(id);
    const correctieId = leesMeldingId(correctie);
    const invoer = uitlegSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    try {
      return await this.nietOvernemen.nietOvernemen(gebruiker, meldingId, correctieId, invoer.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
