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
import { alsInwoner } from '../../../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { inhoudInBase64, uitBase64 } from '../../../documentinhoud/adapters/http/bijlage.js';
import { InzendingAlOntvangen } from '../../../inzending/inzending.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { GeenInwoner } from '../../../personen/application/inwoner.js';
import { InkomensaanvraagNietGevonden } from '../../application/aanvrager.js';
import {
  BesluitRaadToevoegen,
  type DocumentOntvangen,
  InkomensdocumentGeweigerd,
} from '../../application/besluit-raad-toevoegen.js';
import {
  BijstandAanvragen,
  type BijstandAangevraagd,
  BijstandsaanvraagGeweigerd,
  type Formuliergegevens,
} from '../../application/bijstand-aanvragen.js';
import {
  type EigenBijstandsaanvraag,
  type EigenBijstandsaanvraagDetail,
  EigenBijstandsaanvragen,
} from '../../application/eigen-bijstandsaanvragen.js';
import { centen, HOOGSTE_BEDRAG } from '../../domain/centen.js';
import { LEEFVORMEN } from '../../domain/route.js';

// Invoer aan de grens altijd met Zod (security.md). Een extra veld geeft 400, dus ook gegevens over een partner (V-I16). De fout noemt nooit een
// waarde (R-072).
const bedrag = z.number().int().min(0).max(HOOGSTE_BEDRAG).transform(centen);
const aanvraagSchema = z.strictObject({
  leefvorm: z.enum(LEEFVORMEN),
  /** De eerste dag van de maand waarover het scherm het inkomen vroeg. */
  inkomensmaand: z.iso.date().transform(kalenderdatum),
  /** Netto, met vakantietoeslag, in centen, over de kalendermaand vóór de aanvraag. */
  maandinkomen: bedrag,
  /** De grens die op het scherm stond, in centen. */
  getoondeGrens: bedrag,
  /** Alleen als het vermogen boven die grens ligt; anders null. */
  vermogen: bedrag.nullable(),
  /** Alleen de lengte; de use case toetst het nummer (422 met een auditregel). */
  rekeningnummer: z.string().min(1).max(64),
  /** Uitdrukkelijk ingestemd met berichten via het portaal, voor deze aanvraag (B-007 art. 2:8). */
  instemmingPortaal: z.boolean(),
  /** Dezelfde sleutel nog een keer is hetzelfde verzoek (ADR-0046). */
  inzending: z.uuid().optional(),
});
// De inhoud komt als base64 in JSON; alleen deze route mag een grote body hebben (`app-instellingen.ts`).
const documentSchema = z.strictObject({ inhoud: inhoudInBase64, inzending: z.uuid().optional() });
const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

function leesId(waarde: unknown): string {
  const id = idSchema.safeParse(waarde);
  if (!id.success) throw new BadRequestException('Ongeldig nummer');
  return id.data;
}

/** Bestaat niet en niet van jou geven dezelfde 404, zonder reden. */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenInwoner) return new ForbiddenException();
  if (fout instanceof InkomensaanvraagNietGevonden) return new NotFoundException();
  if (fout instanceof InzendingAlOntvangen) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  if (fout instanceof BijstandsaanvraagGeweigerd || fout instanceof InkomensdocumentGeweigerd) {
    return new UnprocessableEntityException({
      ...(new UnprocessableEntityException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  return fout;
}

/** Bijzondere bijstand in het portaal (R-060 tot en met R-062 en R-072 van inkomen; ADR-0047, ADR-0050). Alleen voor de inwoner zelf. */
@Controller('portaal/inkomen')
export class InkomenPortaalController {
  constructor(
    @Inject(BijstandAanvragen) private readonly aanvragen: BijstandAanvragen,
    @Inject(BesluitRaadToevoegen) private readonly besluiten: BesluitRaadToevoegen,
    @Inject(EigenBijstandsaanvragen) private readonly eigen: EigenBijstandsaanvragen,
  ) {}

  /** De maand en de vermogensgrens voor het formulier; `formulier` is null als aanvragen in deze gemeente nu niet kan. */
  @Get('formulier')
  @Rollen('inwoner')
  async formulier(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<{ formulier: Formuliergegevens | null }> {
    return { formulier: await this.#metHttpFout(() => this.aanvragen.formulier(alsInwoner(gebruiker))) };
  }

  /**
   * 201 met de ontvangstbevestiging, ook als dezelfde inzending nog een keer komt; 409 als er met die sleutel al iets anders is ontvangen
   * (ADR-0046); 422 met de reden als het zo niet kan.
   */
  @Post('aanvragen')
  @HttpCode(201)
  @Rollen('inwoner')
  vraagAan(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<BijstandAangevraagd> {
    const invoer = aanvraagSchema.safeParse(body);
    if (!invoer.success) throw new BadRequestException('Ongeldige aanvraag');
    return this.#metHttpFout(() => this.aanvragen.vraagAan(alsInwoner(gebruiker), invoer.data));
  }

  @Get('aanvragen')
  @Rollen('inwoner')
  eigenAanvragen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<EigenBijstandsaanvraag[]> {
    return this.#metHttpFout(() => this.eigen.bekijk(alsInwoner(gebruiker)));
  }

  @Get('aanvragen/:id')
  @Rollen('inwoner')
  eigenAanvraag(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') waarde: unknown,
  ): Promise<EigenBijstandsaanvraagDetail> {
    const id = leesId(waarde);
    return this.#metHttpFout(() => this.eigen.inzien(alsInwoner(gebruiker), id));
  }

  /**
   * Het besluit van de Raad voor Rechtsbijstand bij de eigen aanvraag (R-060). 201, ook als dezelfde inzending nog een keer komt; 404 als de
   * aanvraag niet van jou is; 422 met de reden als het bestand niet past; 409 `al ontvangen`.
   */
  @Post('aanvragen/:id/documenten')
  @HttpCode(201)
  @Rollen('inwoner')
  voegDocumentToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') waarde: unknown,
    @Body() body: unknown,
  ): Promise<DocumentOntvangen> {
    const id = leesId(waarde);
    const invoer = documentSchema.safeParse(body);
    if (!invoer.success) throw new BadRequestException('Ongeldig document');
    const { inhoud, inzending } = invoer.data;
    return this.#metHttpFout(() => this.besluiten.voegToe(alsInwoner(gebruiker), id, uitBase64(inhoud), inzending));
  }

  async #metHttpFout<T>(werk: () => Promise<T>): Promise<T> {
    try {
      return await werk();
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
