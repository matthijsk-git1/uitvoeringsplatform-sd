import {
  BadRequestException,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Body,
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { InzendingAlOntvangen } from '../../../inzending/inzending.js';
import { HuidigeGebruiker, Rollen, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { type BewaringBijDeZaak, bewaringBijDeZaak, Bewaringlezer } from '../../application/bewaring.js';
import { AlGeregistreerd } from '../../application/contactmoment.js';
import { type AfgerondeZaken, AfgerondBekijken } from '../../application/afgerond-bekijken.js';
import { AlAfgehandeld } from '../../application/correctie-afhandelen.js';
import { AlVrijgegeven } from '../../application/documenten-consulent.js';
import { MeldingAanAnderTeam, type NaarAnderTeam } from '../../application/melding-aan-ander-team.js';
import {
  type Herverdeeld,
  InvoerMetReden,
  MeldingHerverdelen,
  OngeldigeInvoer,
  ToewijzingVeranderd,
} from '../../application/melding-herverdelen.js';
import { VerslagVeranderd } from '../../application/verslag-veranderd.js';
import { type MeldingDetail, MeldingInzien, MeldingNietGevonden } from '../../application/melding-inzien.js';
import { MeldingOppakken, type Opgepakt, OppakkenNietMogelijk } from '../../application/melding-oppakken.js';
import { NietVerstrekt } from '../../application/niet-verstrekt.js';
import {
  GeenTeamleider,
  type Teamwerkvoorraad,
  TeamwerkvoorraadBekijken,
} from '../../application/teamwerkvoorraad-bekijken.js';
import { ZaakGeeindigd } from '../../application/persoonlijk-plan.js';
import { AlVerstrekt, ZaakGesloten } from '../../application/verslag-verstrekken.js';
import { GeenConsulent, type Werkvoorraad, WerkvoorraadBekijken } from '../../application/werkvoorraad-bekijken.js';
import { type Overgedragen, TeamNietGevonden, WerkOverdragen } from '../../application/werk-overdragen.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';

// Invoer aan de grens altijd met Zod (security.md).
const peildatumSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .optional();
const meldingIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
// Alleen de vorm; of de reden klopt, toetst de use case, zodat een invoerfout 422 met een auditregel
// geeft en geen 400 zonder (besluiten-briefing-c.md punt 9).
const veld = (max: number) => z.string().max(max).optional();
// Besluit 11 (ADR-0027, aanvulling 2026-12-06): `van` is bij wie de melding lag toen de teamleider de lijst zag, of
// null. Verplicht, zoals `bijgewerkt` bij het verslag (B5); of het klopt, toetst de use case (409 met een auditregel).
const herverdeelSchema = z
  .object({ van: z.string().max(64).nullable(), naar: veld(64), reden: veld(64), toelichting: veld(2000) })
  .strict();
const overdrachtSchema = z.object({ van: veld(64), naar: veld(64), reden: veld(64), toelichting: veld(2000) }).strict();

function leesBody<T>(schema: z.ZodType<T>, waarde: unknown): T {
  const uitkomst = schema.safeParse(waarde ?? {});
  if (!uitkomst.success) throw new BadRequestException('Ongeldig verzoek');
  return uitkomst.data;
}

/**
 * Weigeringen naar HTTP (ADR-0020; besluiten-briefing-c.md punt 9; ook bij inzien en het verslag):
 * mag niet of bestaat niet 404, een invoerfout 422. Beide zonder gegevens van melding of persoon. Een 422
 * van verstrekken of verwerken heeft ook `reden` en zo nodig `leeg` (NietVerstrekt; ADR-0028); een 422 van een
 * document toevoegen, herverdelen of overdragen ook `reden` (InvoerMetReden; ADR-0028, aanvulling 2026-12-04).
 */
export function statusVoorWeigering(fout: unknown): 404 | 409 | 422 | undefined {
  if (fout instanceof MeldingNietGevonden || fout instanceof TeamNietGevonden) return 404;
  if (
    fout instanceof AlVerstrekt ||
    fout instanceof ZaakGesloten ||
    fout instanceof ZaakGeeindigd ||
    fout instanceof AlAfgehandeld ||
    fout instanceof AlVrijgegeven ||
    fout instanceof AlGeregistreerd ||
    fout instanceof ToewijzingVeranderd ||
    fout instanceof VerslagVeranderd ||
    fout instanceof InzendingAlOntvangen
  ) {
    return 409;
  }
  if (fout instanceof OngeldigeInvoer) return 422;
  return undefined;
}

export function alsHttpFout(fout: unknown): unknown {
  const status = statusVoorWeigering(fout);
  if (status === 404) return new NotFoundException();
  // Herverdelen op een verouderde lijst (besluit 11; ADR-0027, aanvulling 2026-12-06), reageren op een verouderd verslag
  // (GC-209), een gewijzigde inzending met dezelfde sleutel (ADR-0046) of een gesloten of doorgestuurde zaak (R-091 en R-092 van wmo-aanvraag): de reden als veld naast de zin.
  if (
    fout instanceof ToewijzingVeranderd ||
    fout instanceof VerslagVeranderd ||
    fout instanceof InzendingAlOntvangen ||
    fout instanceof ZaakGesloten ||
    fout instanceof ZaakGeeindigd
  ) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  if (status === 409) return new ConflictException((fout as Error).message);
  if (status === 422) {
    const message = (fout as Error).message;
    // Verstrekken en verwerken: de reden en de lege letters als veld naast de zin (ADR-0028, aanvulling
    // 2026-11-14). Verder dezelfde vorm als een 422 met alleen de zin.
    if (fout instanceof NietVerstrekt) {
      return new UnprocessableEntityException({
        ...(new UnprocessableEntityException(message).getResponse() as object),
        ...fout.weigering,
      });
    }
    // Document toevoegen, herverdelen en overdragen: de fout als vaste waarde naast de zin (ADR-0028, aanvulling
    // 2026-12-04).
    if (fout instanceof InvoerMetReden) {
      return new UnprocessableEntityException({
        ...(new UnprocessableEntityException(message).getResponse() as object),
        reden: fout.reden,
      });
    }
    return new UnprocessableEntityException(message);
  }
  return fout;
}

export function leesMeldingId(waarde: unknown): string {
  const uitkomst = meldingIdSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException('Ongeldig melding-ID');
  return uitkomst.data;
}

export function leesPeildatum(waarde: unknown): Kalenderdatum | undefined {
  const uitkomst = peildatumSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException('Ongeldige peildatum');
  if (uitkomst.data === undefined) return undefined;
  try {
    return kalenderdatum(uitkomst.data);
  } catch {
    throw new BadRequestException('Ongeldige peildatum');
  }
}

/**
 * Werkvoorraad, melding inzien en oppakken (ADR-0015, ADR-0020, R-004): alleen consulenten, toegang
 * via de toewijzing. Teamwerkvoorraad, herverdelen en overdragen: alleen teamleiders, per team
 * (ADR-0020, ADR-0027).
 */
@Controller()
export class WerkvoorraadController {
  constructor(
    @Inject(WerkvoorraadBekijken) private readonly werkvoorraad: WerkvoorraadBekijken,
    @Inject(MeldingInzien) private readonly melding: MeldingInzien,
    @Inject(MeldingOppakken) private readonly oppakken: MeldingOppakken,
    @Inject(TeamwerkvoorraadBekijken) private readonly teamwerkvoorraad: TeamwerkvoorraadBekijken,
    @Inject(MeldingHerverdelen) private readonly herverdelen: MeldingHerverdelen,
    @Inject(MeldingAanAnderTeam) private readonly anderTeam: MeldingAanAnderTeam,
    @Inject(WerkOverdragen) private readonly overdragen: WerkOverdragen,
    @Inject(Bewaringlezer) private readonly bewaring: Bewaringlezer,
    @Inject(AfgerondBekijken) private readonly afgerond: AfgerondBekijken,
  ) {}

  @Get('werkvoorraad')
  @Rollen('consulent')
  async bekijk(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Werkvoorraad> {
    try {
      return await this.werkvoorraad.voor(gebruiker, leesPeildatum(peildatum));
    } catch (fout) {
      // De guard laat alleen een consulent door; de use case toetst rol en doel nog eens (R-005, B1).
      if (fout instanceof GeenConsulent) throw new ForbiddenException();
      throw fout;
    }
  }

  /** De eigen afgeronde zaken, nog zes weken (R-004): dezelfde toegang als de werkvoorraad, en een auditregel per getoonde zaak. */
  @Get('werkvoorraad/afgerond')
  @Rollen('consulent')
  async bekijkAfgerond(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<AfgerondeZaken> {
    try {
      return await this.afgerond.voor(gebruiker, leesPeildatum(peildatum));
    } catch (fout) {
      if (fout instanceof GeenConsulent) throw new ForbiddenException();
      throw fout;
    }
  }

  /**
   * De teamwerkvoorraad (ADR-0020): alleen met de rol teamleider, en dan alleen de teams waarvan je
   * teamleider bent. Geen team-ID in de URL; welke teams volgt uit het token en de database.
   */
  @Get('teamwerkvoorraad')
  @Rollen('teamleider')
  async bekijkTeam(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Teamwerkvoorraad> {
    try {
      return await this.teamwerkvoorraad.voor(gebruiker, leesPeildatum(peildatum));
    } catch (fout) {
      if (fout instanceof GeenTeamleider) throw new ForbiddenException();
      throw fout;
    }
  }

  /**
   * De use case controleert rol en toewijzing; elke weigering is 404 met een auditregel (ADR-0020). Daarna de
   * bewaring van de zaak erbij (R-034 van archief; ADR-0040, optie 4A): de categorie, de grondslag, de laatste
   * wijziging en de vroegste dag van vernietigen, of null bij "geen categorie". Geen nieuwe raadpleging: de
   * auditregel van het inzien dekt het.
   */
  @Get('meldingen/:id')
  @ToegangInUseCase()
  async inzien(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<MeldingDetail & { readonly bewaring: BewaringBijDeZaak | null }> {
    const meldingId = leesMeldingId(id);
    const dag = leesPeildatum(peildatum);
    try {
      const detail = await this.melding.inzien(gebruiker, meldingId, dag);
      const bewaring = bewaringBijDeZaak(await this.bewaring.vanMelding(gebruiker.gemeente, meldingId, dag));
      return { ...detail, bewaring };
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      throw fout;
    }
  }

  /**
   * 404 zonder rol consulent of zonder toewijzing (ADR-0015, ADR-0020); 409 als de melding niet
   * meer kan worden opgepakt.
   */
  @Post('meldingen/:id/oppakken')
  @HttpCode(200)
  @ToegangInUseCase()
  async pakOp(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<Opgepakt> {
    const meldingId = leesMeldingId(id);
    try {
      return await this.oppakken.pakOp(gebruiker, meldingId);
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      if (fout instanceof OppakkenNietMogelijk) throw new ConflictException(fout.message);
      throw fout;
    }
  }

  /**
   * Herverdelen door de teamleider van het team (R-010): 404 als je dat niet bent, de melding niet
   * bestaat of de nieuwe consulent niet in het team zit; 409 met de reden `toewijzing veranderd` als de melding niet
   * meer bij `van` ligt (besluit 11); 422 bij een invoerfout. Zonder `van` 400. Elke weigering, behalve de 400, schrijft
   * een auditregel (ADR-0020).
   */
  @Post('meldingen/:id/herverdelen')
  @HttpCode(200)
  @ToegangInUseCase()
  async herverdeel(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Herverdeeld> {
    const meldingId = leesMeldingId(id);
    const invoer = leesBody(herverdeelSchema, body);
    try {
      return await this.herverdelen.herverdeel(gebruiker, meldingId, invoer);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Naar een ander team van de Wmo, door de teamleider van het team waar de melding ligt (R-010, AUD-017). Weigeringen zoals bij
   * herverdelen; ook een team dat niet bestaat of van een ander domein is, geeft 404.
   */
  @Post('meldingen/:id/ander-team')
  @HttpCode(200)
  @ToegangInUseCase()
  async naarAnderTeam(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<NaarAnderTeam> {
    const meldingId = leesMeldingId(id);
    const invoer = leesBody(herverdeelSchema, body);
    try {
      return await this.anderTeam.draagOver(gebruiker, meldingId, invoer);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Het werk van een consulent in één keer overdragen (R-010). Zonder de rol teamleider 403, zoals de
   * teamwerkvoorraad (T6); geen teamleider van dit team of een consulent buiten het team 404, een
   * invoerfout 422, beide met een auditregel.
   */
  @Post('teams/:team/overdragen')
  @HttpCode(200)
  @Rollen('teamleider')
  async draagOver(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<Overgedragen> {
    const teamId = leesMeldingId(team);
    const invoer = leesBody(overdrachtSchema, body);
    try {
      return await this.overdragen.draagOver(gebruiker, teamId, invoer);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
