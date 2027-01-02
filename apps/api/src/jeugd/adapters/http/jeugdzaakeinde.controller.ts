import { Body, Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type JeugdaanvraagDoorgestuurd, JeugdaanvraagDoorsturen } from '../../application/aanvraag-doorsturen.js';
import {
  type JeugdzaakHeropend,
  type JeugdzaakIsGesloten,
  JeugdzaakSluiten,
} from '../../application/jeugdzaak-sluiten.js';
import {
  type Jeugdeindebrief,
  type JeugdzaakeindeInBeeld,
  JeugdzaakeindeInzien,
} from '../../application/jeugdzaakeinde-inzien.js';
import type { MetJeugdzaakkop } from '../../application/zaakkop.js';
import { lees, leesId, metHttpFout } from './werkplek-verzoek.js';

// Alleen de vorm, met Zod; de lijsten, de dagen en de lengtes toetst de use case, met 422 en een auditregel. De grenzen hier zijn ruimer.
const veld = (lengte: number) => z.string().max(lengte).default('');
const doorstuurSchema = z.strictObject({ soort: veld(40), naar: veld(1000), dag: veld(100), reden: veld(10_000) });
const sluitSchema = z.strictObject({ reden: veld(40), andereZaak: veld(40) });

/**
 * Een aanvraag jeugdhulp doorsturen (R-095), of de zaak sluiten zonder besluit en heropenen (R-096 in docs/context/jeugd/regels.md; ADR-0055). Alleen de
 * jeugdconsulent bij wie ze nu ligt: elke weigering op de toegang is 404 met een auditregel. 409 met de reden als de stand het niet toelaat, 422 bij een
 * fout in de invoer, of als de gezagsbron niet antwoordt.
 */
@Controller('jeugd/aanvragen/:id')
export class JeugdzaakeindeController {
  constructor(
    @Inject(JeugdaanvraagDoorsturen) private readonly doorsturen: JeugdaanvraagDoorsturen,
    @Inject(JeugdzaakSluiten) private readonly sluiten: JeugdzaakSluiten,
    @Inject(JeugdzaakeindeInzien) private readonly inzien: JeugdzaakeindeInzien,
  ) {}

  /** Hoe de zaak eindigde, wat er eerder gebeurde en wat nu kan. */
  @Get('einde')
  @ToegangInUseCase()
  zaakeinde(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<JeugdzaakeindeInBeeld & MetJeugdzaakkop> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.inzien.inzien(gebruiker, aanvraag));
  }

  /** Eén keer, en niet terug te draaien. */
  @Post('doorsturen')
  @HttpCode(201)
  @ToegangInUseCase()
  stuurDoor(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdaanvraagDoorgestuurd> {
    const aanvraag = leesId(id);
    const invoer = lees(doorstuurSchema, body);
    return metHttpFout(() => this.doorsturen.stuurDoor(gebruiker, aanvraag, invoer));
  }

  /** Niet `sluiten`: dat is het dossier sluiten na een besluit (R-046). */
  @Post('sluiten-zonder-besluit')
  @HttpCode(201)
  @ToegangInUseCase()
  sluit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdzaakIsGesloten> {
    const aanvraag = leesId(id);
    const invoer = lees(sluitSchema, body);
    return metHttpFout(() => this.sluiten.sluit(gebruiker, aanvraag, invoer));
  }

  @Post('heropenen')
  @HttpCode(201)
  @ToegangInUseCase()
  heropen(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<JeugdzaakHeropend> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.sluiten.heropen(gebruiker, aanvraag));
  }

  /** De bevestiging om af te drukken, voor een ouder zonder bericht in het portaal. POST, want de toets van het gezag wordt vastgelegd. */
  @Post('einde/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  openBrief(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Jeugdeindebrief> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.inzien.openBrief(gebruiker, aanvraag));
  }
}
