import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  alsBijlage,
  type DownloadAntwoord,
  inhoudInBase64,
  uitBase64,
} from '../../../documentinhoud/adapters/http/bijlage.js';
import { type BewaringBijEenDocument, bewaringBijEenDocument, Bewaringlezer } from '../../application/bewaring.js';
import type { CliëntVanDeZaak } from '../../application/client-van-de-zaak.js';
import {
  DocumentenBekijken,
  DocumentToevoegen,
  type DocumentVoorDeConsulent,
  DocumentVrijgeven,
} from '../../application/documenten-consulent.js';
import type { Zaakkop } from '../../application/zaakkop.js';
import { alsHttpFout, leesMeldingId, leesPeildatum } from './werkvoorraad.controller.js';

// Documenten bij een melding voor de consulent (R-018; ADR-0030). Zod controleert alleen de vorm; of soort,
// herkomst, onderwerp en inhoud kloppen, toetst de use case, zodat een invoerfout 422 met een auditregel
// geeft en geen 400 zonder (besluiten-briefing-c.md punt 9). De inhoud komt als base64 in JSON; de grote
// body mag alleen op deze route (grote-json.ts). De grenzen hier zijn ruimer dan die van het domein.
const documentSchema = z.strictObject({
  soort: z.string().max(40).optional(),
  herkomst: z.string().max(40).optional(),
  onderwerp: z.string().max(400).optional(),
  inhoud: inhoudInBase64,
  /** Dezelfde sleutel nog een keer is hetzelfde verzoek (ADR-0046). */
  inzending: z.uuid().optional(),
});

/** Alleen de consulent aan wie de melding is toegewezen; elke weigering is 404 of 422 met een auditregel. */
@Controller()
export class DocumentenController {
  constructor(
    @Inject(DocumentToevoegen) private readonly toevoegen: DocumentToevoegen,
    @Inject(DocumentenBekijken) private readonly bekijken: DocumentenBekijken,
    @Inject(DocumentVrijgeven) private readonly vrijgeven: DocumentVrijgeven,
    @Inject(Bewaringlezer) private readonly bewaring: Bewaringlezer,
  ) {}

  @Post('meldingen/:id/documenten')
  @HttpCode(201)
  @ToegangInUseCase()
  async voegToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<DocumentVoorDeConsulent> {
    const meldingId = leesMeldingId(id);
    const invoer = documentSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig document');
    const { inhoud, ...gegevens } = invoer.data;
    try {
      return await this.toevoegen.toevoegen(gebruiker, meldingId, {
        ...gegevens,
        inhoud: uitBase64(inhoud),
      });
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * De documenten van de melding. Elk document neemt de bewaring van de zaak over (R-034 van archief; B-052
   * par. 1.5): de categorie, de grondslag en de vroegste dag van vernietigen, of null bij "geen categorie". Eén
   * afleiding per lijst, na de toets van de use case; geen nieuwe raadpleging.
   */
  @Get('meldingen/:id/documenten')
  @ToegangInUseCase()
  async lijst(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Query('peildatum') peildatum: unknown,
  ): Promise<{
    readonly zaaknummer: string;
    readonly cliënt: CliëntVanDeZaak;
    readonly zaakkop: Zaakkop;
    readonly documenten: (DocumentVoorDeConsulent & { readonly bewaring: BewaringBijEenDocument | null })[];
  }> {
    const meldingId = leesMeldingId(id);
    const dag = leesPeildatum(peildatum);
    try {
      const { zaaknummer, cliënt, zaakkop, documenten } = await this.bekijken.lijst(gebruiker, meldingId, dag);
      if (documenten.length === 0) return { zaaknummer, cliënt, zaakkop, documenten: [] };
      const bewaring = bewaringBijEenDocument(await this.bewaring.vanMelding(gebruiker.gemeente, meldingId));
      return { zaaknummer, cliënt, zaakkop, documenten: documenten.map((d) => ({ ...d, bewaring })) };
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** De inhoud, altijd als bijlage: nooit getoond in de pagina, niet geraden als ander type, niet bewaard. */
  @Get('meldingen/:id/documenten/:document')
  @ToegangInUseCase()
  async ophalen(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const meldingId = leesMeldingId(id);
    const documentId = leesMeldingId(document);
    try {
      return alsBijlage(antwoord, await this.bekijken.ophalen(gebruiker, meldingId, documentId));
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** Vrijgeven aan de inwoner (R-018): 404 zonder toegang, 409 als het al vrijgegeven is. */
  @Post('meldingen/:id/documenten/:document/vrijgeven')
  @HttpCode(200)
  @ToegangInUseCase()
  async geefVrij(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
  ): Promise<DocumentVoorDeConsulent> {
    const meldingId = leesMeldingId(id);
    const documentId = leesMeldingId(document);
    try {
      return await this.vrijgeven.vrijgeven(gebruiker, meldingId, documentId);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
