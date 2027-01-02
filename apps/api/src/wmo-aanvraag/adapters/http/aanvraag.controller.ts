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
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { alsInwoner } from '../../../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { alsHttpFout, leesMeldingId } from '../../../wmo-melding/adapters/http/werkvoorraad.controller.js';
import { AanvraagIntrekken, type Ingetrokken, type Intrekkingsbrief } from '../../application/aanvraag-intrekken.js';
import { AanvraagRegistreren } from '../../application/aanvraag-registreren.js';
import { type Aangevraagd, AanvraagGeweigerd, AlAangevraagd } from '../../application/aanvraag-vastleggen.js';
import { AanvraagDoen } from '../../application/aanvragen.js';
import { AlsnogInstemmen } from '../../application/alsnog-instemmen.js';
import { StandVeranderd } from '../../application/dossier.js';
import { type EigenAanvraag, EigenAanvraagInzien } from '../../application/eigen-aanvraag.js';

// Invoer aan de grens altijd met Zod (security.md). Alleen de vorm; of de voorziening, de weg en de dag kloppen,
// toetst de use case, zodat een fout in de inhoud 422 met een auditregel geeft en geen 400 zonder (R-025).
export const veld = (max: number) => z.string().max(max).optional();
const aanvraagSchema = z.strictObject({ voorziening: veld(64), instemmingPortaal: z.boolean().optional() });
const intrekkingSchema = z.strictObject({ dag: veld(100), weg: veld(20) });
const registratieSchema = z.strictObject({ voorziening: veld(64), weg: veld(20), dagVanOntvangst: veld(10) });

export function leesBody<T>(schema: z.ZodType<T>, waarde: unknown): T {
  const uitkomst = schema.safeParse(waarde ?? {});
  if (!uitkomst.success) throw new BadRequestException('Ongeldig verzoek');
  return uitkomst.data;
}

/**
 * Weigeringen naar HTTP: al een aanvraag 409 (PL2); een fout in de inhoud of "nog niet mogelijk" 422, met de reden als
 * vaste waarde naast de zin (zoals `InvoerMetReden`, ADR-0028); mag niet of bestaat niet 404. Zonder gegevens van de
 * melding of de persoon.
 */
export function alsHttpFoutVanAanvraag(fout: unknown): unknown {
  if (fout instanceof AlAangevraagd) return new ConflictException(fout.message);
  if (fout instanceof StandVeranderd) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  if (fout instanceof AanvraagGeweigerd) {
    return new UnprocessableEntityException({
      ...(new UnprocessableEntityException(fout.uitleg).getResponse() as object),
      reden: fout.reden,
    });
  }
  return alsHttpFout(fout);
}

/**
 * De aanvraag (R-025; ADR-0037). In het portaal doet de cliënt haar; in de werkplek registreert de consulent van de
 * melding een aanvraag die langs een andere weg binnenkwam. 201 met de ontvangstbevestiging.
 */
@Controller()
export class AanvraagController {
  constructor(
    @Inject(AanvraagDoen) private readonly doen: AanvraagDoen,
    @Inject(AanvraagRegistreren) private readonly registreren: AanvraagRegistreren,
    @Inject(EigenAanvraagInzien) private readonly inzien: EigenAanvraagInzien,
    @Inject(AlsnogInstemmen) private readonly instemmen: AlsnogInstemmen,
    @Inject(AanvraagIntrekken) private readonly intrekken: AanvraagIntrekken,
  ) {}

  /** Alleen de cliënt; anders 404 met een auditregel. 409 bij een tweede aanvraag, 422 als het nog niet kan. */
  @Post('portaal/meldingen/:id/aanvraag')
  @HttpCode(201)
  @Rollen('inwoner')
  async vraagAan(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Aangevraagd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(aanvraagSchema, body);
    const inwoner = alsInwoner(gebruiker);
    try {
      return await this.doen.aanvragen(inwoner, melding, invoer);
    } catch (fout) {
      throw alsHttpFoutVanAanvraag(fout);
    }
  }

  /**
   * Wat de cliënt bij "mijn zaak" over de aanvraag ziet: de aanvraag met de uiterste beslisdatum en of het besluit is
   * bekendgemaakt, of de lijst met voorzieningen om uit te kiezen. Alleen de cliënt; anders 404 met een auditregel.
   */
  @Get('portaal/meldingen/:id/aanvraag')
  @Rollen('inwoner')
  async eigenAanvraag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<EigenAanvraag> {
    const melding = leesMeldingId(id);
    const inwoner = alsInwoner(gebruiker);
    try {
      return await this.inzien.inzien(inwoner, melding);
    } catch (fout) {
      throw alsHttpFoutVanAanvraag(fout);
    }
  }

  /**
   * Later alsnog instemmen met berichten via het portaal. 204; 404 voor wie niet de cliënt is of zonder aanvraag; 409 met de reden
   * als hij al instemde of het besluit al vaststaat.
   */
  @Post('portaal/meldingen/:id/aanvraag/instemming')
  @HttpCode(204)
  @Rollen('inwoner')
  async stemIn(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<void> {
    const melding = leesMeldingId(id);
    const inwoner = alsInwoner(gebruiker);
    try {
      await this.instemmen.stemIn(inwoner, melding);
    } catch (fout) {
      throw alsHttpFoutVanAanvraag(fout);
    }
  }

  /**
   * Een meldingroute van de werkplek: elke weigering op de toegang is 404 met een auditregel, ook zonder de rol
   * consulent (`@ToegangInUseCase`, ADR-0020); een inwoner krijgt 403 van de guard.
   */
  @Post('meldingen/:id/aanvraag')
  @HttpCode(201)
  @ToegangInUseCase()
  async registreer(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Aangevraagd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(registratieSchema, body);
    try {
      return await this.registreren.registreer(gebruiker, melding, invoer);
    } catch (fout) {
      throw alsHttpFoutVanAanvraag(fout);
    }
  }

  /**
   * De cliënt trok de aanvraag in (R-048): de dag en de manier. Eén keer, en niet terug te draaien. 409 met de reden na het
   * vaststellen of een eerdere intrekking, 422 met de reden bij een fout in de invoer.
   */
  @Post('meldingen/:id/aanvraag/intrekking')
  @HttpCode(201)
  @ToegangInUseCase()
  async trekIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Ingetrokken> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(intrekkingSchema, body);
    try {
      return await this.intrekken.trekIn(gebruiker, melding, invoer);
    } catch (fout) {
      throw alsHttpFoutVanAanvraag(fout);
    }
  }

  /** De bevestiging van een intrekking om af te drukken, voor een cliënt zonder bericht in het portaal. POST, zoals bij een besluit. */
  @Post('meldingen/:id/aanvraag/intrekking/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  async openIntrekkingsbrief(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<Intrekkingsbrief> {
    const melding = leesMeldingId(id);
    try {
      return await this.intrekken.openBrief(gebruiker, melding);
    } catch (fout) {
      throw alsHttpFoutVanAanvraag(fout);
    }
  }
}
