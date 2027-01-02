import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { inhoudInBase64, uitBase64 } from '../../../documentinhoud/adapters/http/bijlage.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Formuliergegevens } from '../../application/bijstand-aanvragen.js';
import {
  type GevondenAanvrager,
  type PapierenAanvraagAangenomen,
  PapierenAanvraagAannemen,
} from '../../application/papieren-aanvraag-aannemen.js';
import { centen, HOOGSTE_BEDRAG } from '../../domain/centen.js';
import { PAPIERWEGEN } from '../../domain/papieren-aanvraag.js';
import { LEEFVORMEN } from '../../domain/route.js';
import { lees, metHttpFout } from './inkomen-verzoek.js';

const datum = z.iso.date().transform(kalenderdatum);
const bedrag = z.int().min(0).max(HOOGSTE_BEDRAG).transform(centen);
// Het BSN staat in de body en nooit in een URL. De use case toetst het (422 met een auditregel).
const bsn = z.string().trim().max(20);
const opzoekSchema = z.strictObject({ bsn });
/** Null is: de brief zegt het niet. De scan komt als base64 in JSON; deze route mag een grote body hebben (`app-instellingen.ts`). */
const aanvraagSchema = z.strictObject({
  bsn,
  weg: z.enum(PAPIERWEGEN),
  ontvangenOp: datum,
  leefvorm: z.enum(LEEFVORMEN).nullable(),
  /** De partner in de brief (R-098); `toestemming` is waar als die meetekende. */
  partner: z
    .union([
      z.strictObject({ soort: z.literal('gegevens'), bsn, toestemming: z.boolean() }),
      z.strictObject({ soort: z.literal('zaak tussen partners') }),
    ])
    .nullish(),
  maandinkomen: bedrag.nullable(),
  vermogen: z.strictObject({ getoondeGrens: bedrag, bedrag: bedrag.nullable() }).nullable(),
  rekeningnummer: z.string().trim().min(1).max(64).nullable(),
  // Ruimer dan de grens van het domein: te lang geeft daar 422 met de reden.
  kantoor: z.strictObject({ naam: z.string().trim().max(2000), wilBetaling: z.boolean() }).nullable(),
  scan: inhoudInBase64,
  inzending: z.uuid(),
});

/** Een aanvraag bijzondere bijstand op papier aannemen (R-097 van inkomen). Naast de rol toetst de use case of de medewerker in een team van Inkomen zit (403). */
@Controller('inkomen')
@Rollen('inkomensconsulent', 'inkomensteamleider')
export class InkomenPapierController {
  constructor(@Inject(PapierenAanvraagAannemen) private readonly papier: PapierenAanvraagAannemen) {}

  /** De maand van het inkomen en de vermogensgrens bij een dag van ontvangst; 422 als er voor die dag geen grens is. */
  @Get('papieren-aanvragen/formulier/:dag')
  formulier(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('dag') dag: unknown): Promise<Formuliergegevens> {
    const ontvangenOp = lees(datum, dag);
    return metHttpFout(() => this.papier.formulier(gebruiker, ontvangenOp));
  }

  /** De naam, de geboortedatum en het adres bij een BSN, om met de brief te vergelijken; 422 als de BRP het niet kent. Met een auditregel. */
  @Post('aanvragers/opzoeken')
  @HttpCode(200)
  zoekOp(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<GevondenAanvrager> {
    const invoer = lees(opzoekSchema, body);
    return metHttpFout(() => this.papier.zoekOp(gebruiker, invoer.bsn));
  }

  /** 201 met het zaaknummer, ook als dezelfde inzending nog een keer komt; 409 als er met die sleutel iets anders is ontvangen (ADR-0046). */
  @Post('papieren-aanvragen')
  @HttpCode(201)
  neemAan(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<PapierenAanvraagAangenomen> {
    const { scan, ...brief } = lees(aanvraagSchema, body);
    return metHttpFout(() => this.papier.neemAan(gebruiker, { ...brief, scan: uitBase64(scan) }));
  }
}
