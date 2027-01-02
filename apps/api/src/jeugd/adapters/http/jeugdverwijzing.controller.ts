import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import type { Besluitbrief } from '../../application/besluit-per-post.js';
import { BriefNaVerwijzing } from '../../application/brief-na-verwijzing.js';
import { GezagOpvragen } from '../../application/gezag-opvragen.js';
import { type VerwijzingstoetsVoorDeConsulent, VerwijzingToetsen } from '../../application/verwijzing-toetsen.js';
import { type VerzoekInDeLijst, VerzoekenZonderZaak } from '../../application/verzoeken-zonder-zaak.js';
import type { MetJeugdzaakkop } from '../../application/zaakkop.js';
import type { Gezagsvaststelling } from '../../domain/gezagsdragers.js';
import { lees, leesId, metHttpFout } from './werkplek-verzoek.js';

const keuze = z.string().trim().max(100).default('');
const antwoord = z.boolean().nullable().default(null);
// Ruimer dan de grens van het domein: te lang geeft daar 422 met de reden.
const toelichting = z.string().max(8_000).default('');
const toetsSchema = z.strictObject({
  versie: z.number().int().min(0),
  woonplaats: z.strictObject({ uitkomst: keuze, grond: keuze }).default({ uitkomst: '', grond: '' }),
  woonplaatsToelichting: toelichting,
  verwijzing: antwoord,
  verwijzingToelichting: toelichting,
  contract: antwoord,
  contractToelichting: toelichting,
});

/**
 * Een zaak die met een verwijzing van een arts begon (R-110 tot en met R-114 in docs/context/jeugd/regels.md; ADR-0058). Het besluit zelf loopt via de routes van het
 * besluit. De lijst eist de rol (403); op één aanvraag beslist de use case, zodat elke weigering een 404 met een auditregel is.
 */
@Controller('jeugd')
export class JeugdverwijzingController {
  constructor(
    @Inject(VerzoekenZonderZaak) private readonly verzoeken: VerzoekenZonderZaak,
    @Inject(VerwijzingToetsen) private readonly toetsen: VerwijzingToetsen,
    @Inject(GezagOpvragen) private readonly gezag: GezagOpvragen,
    @Inject(BriefNaVerwijzing) private readonly brief: BriefNaVerwijzing,
  ) {}

  /** Verzoeken van een aanbieder waar geen zaak van kwam (R-110), acht weken lang. Zonder iets over het kind. */
  @Get('verzoeken-zonder-zaak')
  @Rollen('jeugdteamleider')
  zonderZaak(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<VerzoekInDeLijst[]> {
    return metHttpFout(() => this.verzoeken.lijst(gebruiker));
  }

  /** De toets van de verwijzing (R-113); versie 0 als er nog geen is. */
  @Get('aanvragen/:id/verwijzing')
  @ToegangInUseCase()
  toets(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<VerwijzingstoetsVoorDeConsulent & MetJeugdzaakkop> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.toetsen.inzien(gebruiker, aanvraag));
  }

  /** Een nieuwe versie; onvolledig mag. 409 als een ander scherm intussen opsloeg. */
  @Put('aanvragen/:id/verwijzing')
  @ToegangInUseCase()
  slaToetsOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<VerwijzingstoetsVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { versie, ...invoer } = lees(toetsSchema, body);
    return metHttpFout(() => this.toetsen.slaOp(gebruiker, aanvraag, versie, invoer));
  }

  /** Vraagt de bron wie het gezag heeft (R-114). Zwijgt de bron, dan is dat ook een antwoord: 200 met de uitkomst. */
  @Post('aanvragen/:id/gezag')
  @HttpCode(200)
  @ToegangInUseCase()
  vraagGezagOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly uitkomst: Gezagsvaststelling }> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.gezag.vraagOp(gebruiker, aanvraag));
  }

  /**
   * De brief aan één ouder met gezag (R-114), om af te drukken; het gezag wordt nu opnieuw opgevraagd. POST, want het openen wordt vastgelegd. 404 als deze persoon
   * het gezag in deze zaak nooit had, 409 `gezag veranderd` als hij het nu niet meer heeft.
   */
  @Post('aanvragen/:id/besluit/brief/:ouder')
  @HttpCode(200)
  @ToegangInUseCase()
  openBrief(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('ouder') ouder: unknown,
  ): Promise<Besluitbrief> {
    const aanvraag = leesId(id);
    const persoon = leesId(ouder);
    return metHttpFout(() => this.brief.open(gebruiker, aanvraag, persoon));
  }
}
