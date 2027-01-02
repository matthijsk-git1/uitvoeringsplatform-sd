import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { alsInwoner } from '../../../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { inhoudInBase64, uitBase64 } from '../../../documentinhoud/adapters/http/bijlage.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { InkomensdocumentToevoegen, type DocumentOntvangen } from '../../application/inkomensdocument-toevoegen.js';
import {
  BijstandAanvragen,
  type BijstandAangevraagd,
  type Formuliergegevens,
} from '../../application/bijstand-aanvragen.js';
import { PartnertoestemmingGeven } from '../../application/partnertoestemming-geven.js';
import { BijstandInstemmen } from '../../application/bijstand-instemmen.js';
import {
  type EigenBijstandsaanvraag,
  type EigenBijstandsaanvraagDetail,
  EigenBijstandsaanvragen,
} from '../../application/eigen-bijstandsaanvragen.js';
import { centen, HOOGSTE_BEDRAG } from '../../domain/centen.js';
import { INKOMENSDOCUMENTSOORTEN } from '../../domain/document.js';
import { TOESTEMMINGEN } from '../../domain/inkomensfeit.js';
import { LEEFVORMEN, PARTNERBELETTEN } from '../../domain/route.js';
import { lees, leesId, metHttpFout } from './inkomen-verzoek.js';

// Invoer aan de grens altijd met Zod (security.md). Een extra veld geeft 400, dus ook meer over een partner dan nodig (V-I16). De fout noemt nooit een
// waarde (R-072).
const bedrag = z.number().int().min(0).max(HOOGSTE_BEDRAG).transform(centen);
const aanvraagSchema = z.strictObject({
  leefvorm: z.enum(LEEFVORMEN),
  /** Alleen bij `met partner` (R-098). De use case toetst het BSN met de geboortedatum in de BRP (422 met een auditregel). */
  partner: z
    .union([
      z.strictObject({
        soort: z.literal('gegevens'),
        bsn: z.string().trim().max(20),
        geboortedatum: z.iso.date().transform(kalenderdatum),
      }),
      z.strictObject({ soort: z.enum(PARTNERBELETTEN) }),
    ])
    .optional(),
  /** De eerste dag van de maand waarover het scherm het inkomen vroeg. */
  inkomensmaand: z.iso.date().transform(kalenderdatum),
  /** Netto, met vakantietoeslag, in centen, over de kalendermaand vóór de aanvraag; met een partner van beiden samen, net als het vermogen. */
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
const toestemmingSchema = z.strictObject({ toestemming: z.enum(TOESTEMMINGEN) });
// De inhoud komt als base64 in JSON; alleen deze route mag een grote body hebben (`app-instellingen.ts`).
const documentSchema = z.strictObject({
  /** Een ander stuk dan het besluit van de Raad kan alleen als de gemeente erom vroeg (422 `stuk niet gevraagd`). */
  soort: z.enum(INKOMENSDOCUMENTSOORTEN).default('besluit van de Raad'),
  inhoud: inhoudInBase64,
  inzending: z.uuid().optional(),
});

/** Bijzondere bijstand in het portaal (R-060 tot en met R-062 en R-072 van inkomen; ADR-0047, ADR-0050). Alleen voor de inwoner zelf. */
@Controller('portaal/inkomen')
export class InkomenPortaalController {
  constructor(
    @Inject(BijstandAanvragen) private readonly aanvragen: BijstandAanvragen,
    @Inject(InkomensdocumentToevoegen) private readonly documenten: InkomensdocumentToevoegen,
    @Inject(EigenBijstandsaanvragen) private readonly eigen: EigenBijstandsaanvragen,
    @Inject(BijstandInstemmen) private readonly instemmen: BijstandInstemmen,
    @Inject(PartnertoestemmingGeven) private readonly toestemming: PartnertoestemmingGeven,
  ) {}

  /** De maand en de vermogensgrens voor het formulier; `formulier` is null als aanvragen in deze gemeente nu niet kan. */
  @Get('formulier')
  @Rollen('inwoner')
  async formulier(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<{ formulier: Formuliergegevens | null }> {
    return { formulier: await metHttpFout(() => this.aanvragen.formulier(alsInwoner(gebruiker))) };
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
    return metHttpFout(() => this.aanvragen.vraagAan(alsInwoner(gebruiker), invoer.data));
  }

  @Get('aanvragen')
  @Rollen('inwoner')
  eigenAanvragen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<EigenBijstandsaanvraag[]> {
    return metHttpFout(() => this.eigen.bekijk(alsInwoner(gebruiker)));
  }

  @Get('aanvragen/:id')
  @Rollen('inwoner')
  eigenAanvraag(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') waarde: unknown,
  ): Promise<EigenBijstandsaanvraagDetail> {
    const id = leesId(waarde);
    return metHttpFout(() => this.eigen.inzien(alsInwoner(gebruiker), id));
  }

  /**
   * Het besluit van de Raad voor Rechtsbijstand bij de eigen aanvraag, of een ander stuk waar de gemeente om vroeg (R-060, R-063). 201, ook als dezelfde inzending nog een keer komt; 404 als de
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
    const { soort, inhoud, inzending } = invoer.data;
    return metHttpFout(() => this.documenten.voegToe(alsInwoner(gebruiker), id, soort, uitBase64(inhoud), inzending));
  }

  /** Later alsnog instemmen met berichten via het portaal (B-007 art. 2:8); 409 als dat al is gebeurd of het besluit er al is. */
  @Post('aanvragen/:id/instemming')
  @HttpCode(204)
  @Rollen('inwoner')
  stemIn(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') waarde: unknown): Promise<void> {
    const id = leesId(waarde);
    return metHttpFout(() => this.instemmen.stemIn(alsInwoner(gebruiker), id));
  }

  /** De partner bij deze aanvraag stemt in of niet (R-098); 404 voor ieder ander, ook voor de aanvrager; 409 als het besluit er al is. */
  @Post('aanvragen/:id/toestemming')
  @HttpCode(204)
  @Rollen('inwoner')
  geefToestemming(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') waarde: unknown,
    @Body() body: unknown,
  ): Promise<void> {
    const id = leesId(waarde);
    const { toestemming } = lees(toestemmingSchema, body);
    return metHttpFout(() => this.toestemming.antwoord(alsInwoner(gebruiker), id, toestemming));
  }
}
