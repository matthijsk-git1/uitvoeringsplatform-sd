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
  Query,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { MeldingNietGevonden } from '../../../wmo-melding/application/melding-inzien.js';
import { GeenTeamleider } from '../../../wmo-melding/application/teamwerkvoorraad-bekijken.js';
import { type Kalenderdatum, kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import {
  type Lijstregel,
  OngeldigeUitzondering,
  OordeelNietMogelijk,
  type UitgezonderdeZaken,
  VernietigingOordelen,
  type Vernietigingslijst,
  VernietigingslijstBekijken,
} from '../../application/vernietigingslijst.js';

// Invoer aan de grens altijd met Zod (security.md).
const datumSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const zaakSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
// Alleen de vorm; of de reden en de einddatum kloppen, toetst de use case, zodat een fout in de inhoud 422 met een
// auditregel geeft en geen 400 zonder (R-035).
const uitzonderingSchema = z
  .object({
    reden: z.string().max(2000).optional(),
    einddatum: datumSchema.optional(),
    /** Alleen bij een andere einddatum: de uitzondering die het overzicht toonde. */
    vervangt: z.int().positive().optional(),
  })
  .strict();

function leesDatum(waarde: unknown, wat: string): Kalenderdatum {
  const uitkomst = datumSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException(`Ongeldige ${wat}`);
  try {
    return kalenderdatum(uitkomst.data);
  } catch {
    throw new BadRequestException(`Ongeldige ${wat}`);
  }
}

function leesZaak(waarde: unknown): string {
  const uitkomst = zaakSchema.safeParse(waarde);
  if (!uitkomst.success) throw new BadRequestException('Ongeldig nummer van de zaak');
  return uitkomst.data;
}

/** De weigeringen van een oordeel als HTTP-fout: 403, 404, 409 en 422, de laatste twee met de reden als veld. */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenTeamleider) return new ForbiddenException();
  if (fout instanceof MeldingNietGevonden) return new NotFoundException();
  if (fout instanceof OordeelNietMogelijk) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  if (fout instanceof OngeldigeUitzondering) {
    return new UnprocessableEntityException({
      ...(new UnprocessableEntityException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  return fout;
}

/**
 * De vernietigingslijst en de controle (R-035; ADR-0041): alleen met de rol teamleider, en dan alleen de zaken van de
 * teams waarvan je teamleider bent. Geen team in de URL; welke teams volgt uit het token en de database van de eigen
 * gemeente. Vernietigen kan hier niet: dat is een beheercommando (R-036).
 */
@Controller()
export class VernietigingslijstController {
  constructor(
    @Inject(VernietigingslijstBekijken) private readonly lijst: VernietigingslijstBekijken,
    @Inject(VernietigingOordelen) private readonly oordelen: VernietigingOordelen,
  ) {}

  /** De lijst op een peildatum (ADR-0015), met vaste velden zonder inhoud en een auditregel per getoonde zaak. */
  @Get('vernietigingslijst')
  @Rollen('teamleider')
  async bekijk(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<Vernietigingslijst> {
    const dag = peildatum === undefined ? undefined : leesDatum(peildatum, 'peildatum');
    try {
      return await this.lijst.voor(gebruiker, dag);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * De uitgezonderde zaken op een peildatum (GC-267). Een eigen route: de reden gaat alleen mee voor wie het overzicht
   * opent.
   */
  @Get('vernietigingslijst/uitgezonderd')
  @Rollen('teamleider')
  async bekijkUitgezonderd(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Query('peildatum') peildatum: unknown,
  ): Promise<UitgezonderdeZaken> {
    const dag = peildatum === undefined ? undefined : leesDatum(peildatum, 'peildatum');
    try {
      return await this.lijst.uitgezonderd(gebruiker, dag);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Akkoord op het vernietigen van een zaak op de lijst, op de echte klok. 404 met een auditregel als je geen
   * teamleider van het team bent of de zaak niet bestaat; 409 met `reden` als ze niet op de lijst staat of al akkoord
   * heeft.
   */
  @Post('vernietigingslijst/:zaak/akkoord')
  @HttpCode(200)
  @Rollen('teamleider')
  async geefAkkoord(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('zaak') zaak: unknown): Promise<Lijstregel> {
    const id = leesZaak(zaak);
    try {
      return await this.oordelen.geefAkkoord(gebruiker, id);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Een zaak uitzonderen met een reden en een einddatum in de toekomst: tot en met die dag staat ze niet op de lijst.
   * 422 met `reden` zonder een van beide; verder zoals akkoord. Met `vervangt` krijgt een uitgezonderde zaak een andere
   * einddatum; 409 als die uitzondering niet meer geldt.
   */
  @Post('vernietigingslijst/:zaak/uitzonderen')
  @HttpCode(200)
  @Rollen('teamleider')
  async zonderUit(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('zaak') zaak: unknown,
    @Body() body: unknown,
  ): Promise<{ readonly zaak: string; readonly uitgezonderdTotEnMet: Kalenderdatum }> {
    const id = leesZaak(zaak);
    const invoer = uitzonderingSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig verzoek');
    // Een datum die niet bestaat (30 februari) is een vormfout: 400.
    const einddatum = invoer.data.einddatum === undefined ? undefined : leesDatum(invoer.data.einddatum, 'einddatum');
    try {
      await this.oordelen.zonderUit(gebruiker, id, {
        reden: invoer.data.reden,
        einddatum,
        vervangt: invoer.data.vervangt,
      });
    } catch (fout) {
      throw alsHttpFout(fout);
    }
    // Na een geslaagde uitzondering is de einddatum er altijd.
    return { zaak: id, uitgezonderdTotEnMet: einddatum as Kalenderdatum };
  }
}
