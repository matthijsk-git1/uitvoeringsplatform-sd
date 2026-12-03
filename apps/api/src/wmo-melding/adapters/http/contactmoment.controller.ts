import { BadRequestException, Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { parseBsn } from '../../../personen/domain/koppelen.js';
import {
  ContactmomentRegistreren,
  ContactmomentVastleggen,
  type Geregistreerd,
  type Vastgelegd,
} from '../../application/contactmoment.js';
import { bsnInvoer } from './bsn-invoer.js';
import { alsHttpFout, leesMeldingId } from './werkvoorraad.controller.js';

// Contactmomenten voor de consulent (R-019; R-VB2). Een contactmoment heeft geen toewijzing; de rol
// consulent beslist (besluiten-briefing-b.md, besluiten voor de bouw punt 1; ADR-0032). Zod controleert
// alleen de vorm, ook van het BSN (negen cijfers die de elfproef halen, anders 400); kanaal en onderwerp toetst de
// use case (422), net als of de gemeente de persoon kent. Het BSN staat nooit in een antwoord of log. Klopt de vorm
// niet maar staat er een geldig BSN in, dan schrijft de use case eerst een auditregel van de weigering (#261).
const contactmomentSchema = z.strictObject({
  kanaal: z.string().max(40).optional(),
  onderwerp: z.string().max(80).optional(),
  bsn: bsnInvoer.optional(),
});

/** Staat er een geldig BSN in de body (negen cijfers met de elfproef), los van wat er verder aan schort? */
const metGeldigBsn = (body: unknown): boolean =>
  typeof body === 'object' && body !== null && 'bsn' in body && bsnInvoer.safeParse(body.bsn).success;

@Controller('contactmomenten')
export class ContactmomentController {
  constructor(
    @Inject(ContactmomentVastleggen) private readonly vastleggen: ContactmomentVastleggen,
    @Inject(ContactmomentRegistreren) private readonly registreren: ContactmomentRegistreren,
  ) {}

  /** Vastleggen (GC-033): anoniem, of aan een persoon die de gemeente al kent; anders 422. */
  @Post()
  @HttpCode(201)
  @Rollen('consulent')
  async legVast(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Vastgelegd> {
    const invoer = contactmomentSchema.safeParse(body ?? {});
    if (!invoer.success) {
      // Een weigering met een BSN schrijft altijd een auditregel, ook als de vorm niet klopt (#261; ADR-0032).
      if (metGeldigBsn(body)) {
        try {
          await this.vastleggen.weigerVormMetBsn(gebruiker);
        } catch (fout) {
          throw alsHttpFout(fout);
        }
      }
      throw new BadRequestException('Ongeldig contactmoment');
    }
    const { bsn, ...rest } = invoer.data;
    try {
      return await this.vastleggen.vastleggen(gebruiker, {
        ...rest,
        ...(bsn === undefined ? {} : { bsn: parseBsn(bsn) }),
      });
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** Registreren als melding (GC-034): 404 onbekend, 409 al een melding, 422 anoniem. */
  @Post(':id/melding')
  @HttpCode(201)
  @Rollen('consulent')
  async registreer(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Geregistreerd> {
    try {
      return await this.registreren.registreer(gebruiker, leesMeldingId(id));
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
