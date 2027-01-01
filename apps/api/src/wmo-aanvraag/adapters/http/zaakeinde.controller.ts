import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { leesMeldingId, leesPeildatum } from '../../../wmo-melding/adapters/http/werkvoorraad.controller.js';
import type { MetZaakkop } from '../../../wmo-melding/application/zaakkop.js';
import { type Doorgestuurd, ZaakDoorsturen } from '../../application/zaak-doorsturen.js';
import { type Gesloten, type Heropend, ZaakSluiten } from '../../application/zaak-sluiten.js';
import { type Eindebrief, type ZaakeindeInBeeld, ZaakeindeInzien } from '../../application/zaakeinde-inzien.js';
import { alsHttpFoutVanAanvraag, leesBody, veld } from './aanvraag.controller.js';

// Alleen de vorm, met Zod; de lijsten, de dagen en de lengtes toetst de use case, met 422 en een auditregel. De grenzen hier zijn ruimer.
const doorstuurSchema = z.strictObject({ soort: veld(40), naar: veld(1000), dag: veld(100), reden: veld(10_000) });
const sluitSchema = z.strictObject({ reden: veld(40), dag: veld(100), weg: veld(20), andereZaak: veld(40) });

/**
 * Een zaak doorsturen (R-091) of sluiten zonder besluit en heropenen (R-092; ADR-0055). Alleen de consulent van de melding: elke weigering op de
 * toegang is 404 met een auditregel (`@ToegangInUseCase`, ADR-0020); een inwoner krijgt 403 van de guard. 409 met de reden als de stand het niet
 * toelaat, 422 met de reden bij een fout in de invoer.
 */
@Controller('meldingen/:id')
export class ZaakeindeController {
  constructor(
    @Inject(ZaakDoorsturen) private readonly doorsturen: ZaakDoorsturen,
    @Inject(ZaakSluiten) private readonly sluiten: ZaakSluiten,
    @Inject(ZaakeindeInzien) private readonly inzien: ZaakeindeInzien,
  ) {}

  /** Hoe de zaak eindigde, wat er eerder gebeurde en wat nu kan. */
  @Get('einde')
  @ToegangInUseCase()
  async zaakeinde(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<ZaakeindeInBeeld & MetZaakkop> {
    const melding = leesMeldingId(id);
    const dag = leesPeildatum(peildatum);
    return netjes(() => this.inzien.inzien(gebruiker, melding, dag));
  }

  /** Eén keer, en niet terug te draaien. */
  @Post('doorsturen')
  @HttpCode(201)
  @ToegangInUseCase()
  async stuurDoor(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Doorgestuurd> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(doorstuurSchema, body);
    return netjes(() => this.doorsturen.stuurDoor(gebruiker, melding, invoer));
  }

  @Post('sluiten')
  @HttpCode(201)
  @ToegangInUseCase()
  async sluit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Gesloten> {
    const melding = leesMeldingId(id);
    const invoer = leesBody(sluitSchema, body);
    return netjes(() => this.sluiten.sluit(gebruiker, melding, invoer));
  }

  @Post('heropenen')
  @HttpCode(201)
  @ToegangInUseCase()
  async heropen(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Heropend> {
    const melding = leesMeldingId(id);
    return netjes(() => this.sluiten.heropen(gebruiker, melding));
  }

  /** De bevestiging om af te drukken, voor een cliënt zonder bericht in het portaal. POST, zoals bij een besluit. */
  @Post('einde/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  async openBrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Eindebrief> {
    const melding = leesMeldingId(id);
    return netjes(() => this.inzien.openBrief(gebruiker, melding));
  }
}

async function netjes<T>(werk: () => Promise<T>): Promise<T> {
  try {
    return await werk();
  } catch (fout) {
    throw alsHttpFoutVanAanvraag(fout);
  }
}
