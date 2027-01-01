import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  type EigenJeugdteam,
  type JeugdaanvraagNaarTeam,
  type JeugdaanvraagToegewezen,
  type JeugdteamMetWerk,
  type JeugdwerkOvergedragen,
  JeugdwerkVerdelen,
} from '../../application/jeugdwerk-verdelen.js';
import {
  type GeslotenJeugdzaak,
  type JeugdwerkRegel,
  type JeugdzaakVoorDeConsulent,
  JeugdzakenBehandelen,
} from '../../application/jeugdzaken-behandelen.js';
import { Beoordelen, type BeoordelingVoorDeConsulent } from '../../application/beoordelen.js';
import { DossierSluiten } from '../../application/dossier-sluiten.js';
import { GezagBehandelen } from '../../application/gezag-behandelen.js';
import {
  type JeugdaanvraagIngetrokken,
  JeugdaanvraagIntrekken,
  type Jeugdintrekkingsbrief,
} from '../../application/jeugdaanvraag-intrekken.js';
import {
  type Jeugdstappen,
  JeugdstappenBekijken,
  type JeugdzakenInStap,
} from '../../application/jeugdstappen-bekijken.js';
import { JEUGDSTAPPEN } from '../../domain/stap.js';
import { WoonplaatsVastleggen } from '../../application/woonplaats-vastleggen.js';
import type { Jeugdstand } from '../../domain/toewijzen.js';
import { lees, leesId, metHttpFout } from './werkplek-verzoek.js';
import type { MetJeugdzaakkop } from '../../application/zaakkop.js';

const toewijsSchema = z.strictObject({
  van: z.string().min(1).max(64).nullable(),
  // De inhoud toetst de use case (422 met de reden), ook of er iemand is gekozen; hier alleen een grens aan de grootte.
  naar: z.string().trim().max(64).default(''),
  reden: z.string().max(100).optional(),
  toelichting: z.string().max(2000).optional(),
});

// Wat er ontbreekt, zegt de use case met 422 en een auditregel, zoals bij de Wmo.
const overdraagSchema = z.strictObject({
  van: z.string().max(64).optional(),
  naar: z.string().max(64).optional(),
  reden: z.string().max(100).optional(),
  toelichting: z.string().max(2000).optional(),
});

const keuze = z.string().trim().max(100).default('');
const andereOuderSchema = z.strictObject({ uitkomst: keuze, dag: keuze, manier: keuze });
// Ruimer dan de grenzen van het domein: te lang geeft daar 422 met de reden.
const onderdeel = z.string().max(8000).default('');
const beoordelingSchema = z.strictObject({
  versie: z.number().int().min(0),
  hulpvraag: onderdeel,
  problemen: onderdeel,
  nodigeHulp: onderdeel,
  eigenMogelijkheden: onderdeel,
  andereWet: onderdeel,
  betrokkenheidKind: onderdeel,
  verantwoordelijke: onderdeel,
});
const woonplaatsSchema = z.strictObject({ uitkomst: keuze, grond: keuze });
const intrekkingSchema = z.strictObject({ dag: keuze, weg: keuze });
const blokkadeSchema = z.strictObject({ reden: keuze });

/**
 * Jeugd in de werkplek (R-041 in docs/context/jeugd/regels.md; ADR-0042). De lijsten eisen de rol (403). Op één aanvraag
 * beslist de use case, zodat elke weigering een 404 met een auditregel is, ook voor wie alleen een rol van de Wmo heeft.
 */
@Controller('jeugd')
export class JeugdWerkplekController {
  constructor(
    @Inject(JeugdzakenBehandelen) private readonly zaken: JeugdzakenBehandelen,
    @Inject(JeugdwerkVerdelen) private readonly werk: JeugdwerkVerdelen,
    @Inject(JeugdstappenBekijken) private readonly stappen: JeugdstappenBekijken,
    @Inject(GezagBehandelen) private readonly gezag: GezagBehandelen,
    @Inject(Beoordelen) private readonly beoordelen: Beoordelen,
    @Inject(WoonplaatsVastleggen) private readonly woonplaats: WoonplaatsVastleggen,
    @Inject(DossierSluiten) private readonly dossier: DossierSluiten,
    @Inject(JeugdaanvraagIntrekken) private readonly intrekken: JeugdaanvraagIntrekken,
  ) {}

  @Get('werkvoorraad')
  @Rollen('jeugdconsulent')
  werkvoorraad(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<JeugdwerkRegel[]> {
    return metHttpFout(() => this.zaken.werkvoorraad(gebruiker));
  }

  /** De eigen zaken die de laatste zes weken zonder besluit dichtgingen (R-096): die staan in geen andere lijst. */
  @Get('werkvoorraad/gesloten')
  @Rollen('jeugdconsulent')
  gesloten(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<GeslotenJeugdzaak[]> {
    return metHttpFout(() => this.zaken.geslotenZonderBesluit(gebruiker));
  }

  @Get('teams')
  @Rollen('jeugdteamleider')
  teams(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<JeugdteamMetWerk[]> {
    return metHttpFout(() => this.werk.teams(gebruiker));
  }

  /** Waar het werk ligt (R-084, ADR-0053): per eigen team en per stap het aantal aanvragen en de langst wachtende; één auditregel per team. */
  @Get('teams/stappen')
  @Rollen('jeugdteamleider')
  stappenPerTeam(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Jeugdstappen> {
    return metHttpFout(() => this.stappen.overzicht(gebruiker));
  }

  /** De aanvragen in één stap, met een auditregel per aanvraag. Geen teamleider van dit team: 404 met een auditregel op het team. */
  @Get('teams/:team/stappen/:stap')
  @Rollen('jeugdteamleider')
  zakenInStap(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Param('stap') stap: unknown,
  ): Promise<JeugdzakenInStap> {
    const teamId = leesId(team);
    const gekozen = lees(z.enum(JEUGDSTAPPEN), stap);
    return metHttpFout(() => this.stappen.zaken(gebruiker, teamId, gekozen));
  }

  /** De eigen teams met de consulenten op naam, zonder de aanvragen: voor werk overdragen. */
  @Get('mijn-teams')
  @Rollen('jeugdteamleider')
  eigenTeams(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<EigenJeugdteam[]> {
    return metHttpFout(() => this.werk.eigenTeams(gebruiker));
  }

  /** Het werk van een consulent in één keer naar een ander in hetzelfde team, met een reden (AUD-069). */
  @Post('teams/:team/overdragen')
  @HttpCode(200)
  @Rollen('jeugdteamleider')
  draagOver(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<JeugdwerkOvergedragen> {
    const teamId = leesId(team);
    const invoer = lees(overdraagSchema, body ?? {});
    return metHttpFout(() => this.werk.draagOver(gebruiker, teamId, invoer));
  }

  @Get('aanvragen/:id')
  @ToegangInUseCase()
  aanvraag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<JeugdzaakVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.zaken.inzien(gebruiker, aanvraag));
  }

  /** De laatste versie van de beoordeling (R-042); versie 0 als er nog geen is. */
  @Get('aanvragen/:id/beoordeling')
  @ToegangInUseCase()
  beoordeling(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<BeoordelingVoorDeConsulent & MetJeugdzaakkop> {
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
    const { versie, ...beoordeling } = lees(beoordelingSchema, body);
    return metHttpFout(() => this.beoordelen.slaOp(gebruiker, aanvraag, versie, beoordeling));
  }

  @Post('aanvragen/:id/oppakken')
  @HttpCode(200)
  @ToegangInUseCase()
  pakOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly stand: Jeugdstand }> {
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
  ): Promise<JeugdaanvraagToegewezen> {
    const aanvraag = leesId(id);
    const invoer = lees(toewijsSchema, body);
    return metHttpFout(() => this.werk.wijsToe(gebruiker, aanvraag, invoer));
  }

  /** Naar een ander Jeugdteam, met een reden (AUD-017); 409 als de aanvraag intussen bij een ander ligt. */
  @Post('aanvragen/:id/ander-team')
  @HttpCode(200)
  @ToegangInUseCase()
  naarAnderTeam(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdaanvraagNaarTeam> {
    const aanvraag = leesId(id);
    const invoer = lees(toewijsSchema, body);
    return metHttpFout(() => this.werk.naarAnderTeam(gebruiker, aanvraag, invoer));
  }

  /** Wat er over de andere ouder met gezag bekend is (R-040); de laatste vastlegging telt. */
  @Post('aanvragen/:id/andere-ouder')
  @HttpCode(200)
  @ToegangInUseCase()
  legAndereOuderVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly uitkomst: string }> {
    const aanvraag = leesId(id);
    const invoer = lees(andereOuderSchema, body);
    return metHttpFout(() => this.gezag.legAndereOuderVast(gebruiker, aanvraag, invoer));
  }

  /** In welke gemeente het kind zijn woonplaats heeft, en op welke grond (R-047); de laatste vastlegging telt. */
  @Post('aanvragen/:id/woonplaats')
  @HttpCode(200)
  @ToegangInUseCase()
  legWoonplaatsVast(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly uitkomst: string }> {
    const aanvraag = leesId(id);
    const invoer = lees(woonplaatsSchema, body);
    return metHttpFout(() => this.woonplaats.legVast(gebruiker, aanvraag, invoer));
  }

  /** De aanvrager mag vanaf het volgende verzoek niets meer voor dit kind (R-039). */
  @Post('aanvragen/:id/blokkade')
  @HttpCode(200)
  @ToegangInUseCase()
  blokkeer(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly id: string; readonly geblokkeerd: boolean }> {
    const aanvraag = leesId(id);
    const invoer = lees(blokkadeSchema, body);
    return metHttpFout(() => this.gezag.blokkeer(gebruiker, aanvraag, invoer));
  }

  @Post('aanvragen/:id/blokkade/opheffen')
  @HttpCode(200)
  @ToegangInUseCase()
  hefBlokkadeOp(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly geblokkeerd: boolean }> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.gezag.hefBlokkadeOp(gebruiker, aanvraag));
  }

  /** R-046: 409 met wat er nog openstaat; daarna verandert er niets meer aan het dossier. */
  @Post('aanvragen/:id/sluiten')
  @HttpCode(200)
  @ToegangInUseCase()
  sluit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<{ readonly id: string; readonly stand: Jeugdstand }> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.dossier.sluit(gebruiker, aanvraag));
  }

  /**
   * R-049: de ouder die aanvroeg, wil niet verder. Het gezag wordt nu opnieuw opgevraagd. Eén keer, en daarna is het dossier dicht; 409 na
   * het vaststellen, 422 als de invoer of het gezag het niet toelaat.
   */
  @Post('aanvragen/:id/intrekking')
  @HttpCode(200)
  @ToegangInUseCase()
  trekIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugdaanvraagIngetrokken> {
    const aanvraag = leesId(id);
    const invoer = lees(intrekkingSchema, body);
    return metHttpFout(() => this.intrekken.trekIn(gebruiker, aanvraag, invoer));
  }

  /** De bevestiging om af te drukken, voor een ouder zonder bericht in het portaal. POST, want de toets wordt vastgelegd. */
  @Post('aanvragen/:id/intrekking/brief')
  @HttpCode(200)
  @ToegangInUseCase()
  openIntrekkingsbrief(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<Jeugdintrekkingsbrief> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.intrekken.openBrief(gebruiker, aanvraag));
  }
}
