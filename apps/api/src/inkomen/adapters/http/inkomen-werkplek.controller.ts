import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Res,
  type StreamableFile,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { alsBijlage, type DownloadAntwoord } from '../../../documentinhoud/adapters/http/bijlage.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { BijstandBeoordelen, type BeoordelingVoorDeConsulent } from '../../application/bijstand-beoordelen.js';
import {
  BijstandBehandelen,
  type BijstandswerkRegel,
  type BijstandszaakVoorDeConsulent,
} from '../../application/bijstand-behandelen.js';
import { type InkomensteamMetWerk, InkomenswerkVerdelen } from '../../application/inkomenswerk-verdelen.js';
import { ANTWOORDEN } from '../../domain/beoordeling.js';
import { centen, HOOGSTE_BEDRAG } from '../../domain/centen.js';
import { TOEVOEGINGSOORTEN } from '../../domain/raadsbesluit.js';
import { LEEFVORMEN } from '../../domain/route.js';
import type { Inkomensstand } from '../../domain/toewijzen.js';
import { leesId, metHttpFout } from './inkomen-verzoek.js';

const toewijsSchema = z.strictObject({
  van: z.string().min(1).max(64).nullable(),
  // De inhoud toetst de use case (422 met de reden), ook of er iemand is gekozen; hier alleen een grens aan de grootte.
  naar: z.string().trim().max(64).default(''),
  reden: z.string().max(100).optional(),
  toelichting: z.string().max(2000).optional(),
});

const datum = z.iso.date().transform(kalenderdatum);
const bedrag = z.int().min(0).max(HOOGSTE_BEDRAG).transform(centen);
// Ruimer dan de grenzen van het domein: te lang geeft daar 422 met de reden.
const tekst = z.string().trim().max(8000);
const antwoord = z.strictObject({ antwoord: z.enum(ANTWOORDEN).nullable(), toelichting: tekst.default('') });

const beoordelingSchema = z.strictObject({
  versie: z.int().min(0),
  kosten: antwoord,
  noodzaak: antwoord,
  omstandigheden: antwoord,
  uitzondering: antwoord,
});

const vastlegverzoek = {
  gezien: z.int().min(0),
  bekendOp: datum,
  vervangt: z.int().min(1).nullable(),
};

const feitSchema = z.strictObject({
  ...vastlegverzoek,
  geldtVanaf: datum,
  waarde: z.discriminatedUnion('soort', [
    z.strictObject({ soort: z.literal('inkomen'), bedrag, overDrieMaanden: z.literal(true).optional() }),
    z.strictObject({ soort: z.literal('vermogen'), getoondeGrens: bedrag, bedrag: bedrag.nullable() }),
    z.strictObject({ soort: z.literal('leefvorm'), leefvorm: z.enum(LEEFVORMEN) }),
  ]),
});

const raadsbesluitSchema = z.strictObject({
  ...vastlegverzoek,
  eigenBijdrage: bedrag,
  besluit: z.strictObject({
    datum,
    kenmerk: tekst,
    soort: z.enum(TOEVOEGINGSOORTEN),
    verlaging: z.boolean(),
    ontvangenDoorAdvocaat: datum.nullable(),
  }),
});

const meldingSchema = z.strictObject({ gemeldOp: datum, reden: tekst });

/** Zonder de waarde: die kan een bedrag of een kenmerk zijn (R-072). */
function lees<T>(schema: z.ZodType<T>, body: unknown): T {
  const invoer = schema.safeParse(body);
  if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
  return invoer.data;
}

/**
 * Bijzondere bijstand in de werkplek (R-063 en R-072 van inkomen; ADR-0050). De lijsten eisen de rol (403). Op één aanvraag beslist de use case, zodat
 * elke weigering een 404 met een auditregel is, ook voor wie alleen een rol van de Wmo of Jeugd heeft (V-I14).
 */
@Controller('inkomen')
export class InkomenWerkplekController {
  constructor(
    @Inject(BijstandBehandelen) private readonly zaken: BijstandBehandelen,
    @Inject(InkomenswerkVerdelen) private readonly werk: InkomenswerkVerdelen,
    @Inject(BijstandBeoordelen) private readonly beoordelen: BijstandBeoordelen,
  ) {}

  @Get('werkvoorraad')
  @Rollen('inkomensconsulent')
  werkvoorraad(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<BijstandswerkRegel[]> {
    return metHttpFout(() => this.zaken.werkvoorraad(gebruiker));
  }

  @Get('teams')
  @Rollen('inkomensteamleider')
  teams(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<InkomensteamMetWerk[]> {
    return metHttpFout(() => this.werk.teams(gebruiker));
  }

  @Get('aanvragen/:id')
  @ToegangInUseCase()
  aanvraag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BijstandszaakVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.zaken.inzien(gebruiker, aanvraag));
  }

  /** Het besluit van de Raad kan iets zeggen over een rechtszaak: alleen de consulent van de aanvraag opent het (R-072). */
  @Get('aanvragen/:id/documenten/:document')
  @ToegangInUseCase()
  async document(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const [aanvraag, nummer] = [leesId(id), leesId(document)];
    return alsBijlage(antwoord, await metHttpFout(() => this.zaken.haalDocument(gebruiker, aanvraag, nummer)));
  }

  @Post('aanvragen/:id/oppakken')
  @HttpCode(200)
  @ToegangInUseCase()
  pakOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly stand: Inkomensstand }> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.zaken.pakOp(gebruiker, aanvraag));
  }

  /** Voor het eerst toewijzen, of herverdelen met een reden; 409 als de aanvraag intussen bij een ander ligt. */
  @Post('aanvragen/:id/toewijzen')
  @HttpCode(200)
  @ToegangInUseCase()
  wijsToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly consulent: string }> {
    const aanvraag = leesId(id);
    const invoer = lees(toewijsSchema, body);
    return metHttpFout(() => this.werk.wijsToe(gebruiker, aanvraag, invoer));
  }

  /** De antwoorden, de feiten en wat eruit volgt (R-063); versie 0 als er nog niets is opgeslagen. */
  @Get('aanvragen/:id/beoordeling')
  @ToegangInUseCase()
  beoordeling(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<BeoordelingVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.beoordelen.inzien(gebruiker, aanvraag));
  }

  /** Een nieuwe versie; 409 als een ander scherm intussen opsloeg. */
  @Put('aanvragen/:id/beoordeling')
  @ToegangInUseCase()
  slaBeoordelingOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { versie, ...antwoorden } = lees(beoordelingSchema, body);
    return metHttpFout(() => this.beoordelen.slaOp(gebruiker, aanvraag, versie, antwoorden));
  }

  /** Een inkomen, vermogen of leefvorm; de eigen bijdrage komt uit het besluit van de Raad. */
  @Post('aanvragen/:id/feiten')
  @HttpCode(200)
  @ToegangInUseCase()
  legFeitVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const feit = lees(feitSchema, body);
    return metHttpFout(() => this.beoordelen.legFeitVast(gebruiker, aanvraag, feit));
  }

  /** Wat in het besluit van de Raad staat, met de eigen bijdrage (R-060). */
  @Post('aanvragen/:id/raadsbesluit')
  @HttpCode(200)
  @ToegangInUseCase()
  legRaadsbesluitVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const nieuw = lees(raadsbesluitSchema, body);
    return metHttpFout(() => this.beoordelen.legRaadsbesluitVast(gebruiker, aanvraag, nieuw));
  }

  /** De inwoner meldde zich al vóór de aanvraag (R-060). */
  @Post('aanvragen/:id/melding')
  @HttpCode(200)
  @ToegangInUseCase()
  legMeldingVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<BeoordelingVoorDeConsulent> {
    const aanvraag = leesId(id);
    const melding = lees(meldingSchema, body);
    return metHttpFout(() => this.beoordelen.legMeldingVast(gebruiker, aanvraag, melding));
  }
}
