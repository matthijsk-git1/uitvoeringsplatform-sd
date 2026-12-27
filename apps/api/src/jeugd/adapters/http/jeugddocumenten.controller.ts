import { Body, Controller, Get, HttpCode, Inject, Param, Post, Res, type StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { HuidigeGebruiker, ToegangInUseCase } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import {
  alsBijlage,
  type DownloadAntwoord,
  inhoudInBase64,
  uitBase64,
} from '../../../documentinhoud/adapters/http/bijlage.js';
import {
  JeugddocumentenBehandelen,
  type JeugddocumentenVoorDeConsulent,
  type JeugddocumentVoorDeConsulent,
} from '../../application/jeugddocumenten-consulent.js';
import { lees, leesId, metHttpFout } from './werkplek-verzoek.js';

// De inhoud komt als base64 in JSON; alleen het toevoegen mag een grote body hebben (`app-instellingen.ts`).
const documentSchema = z.strictObject({ soort: z.string().trim().max(100).default(''), inhoud: inhoudInBase64 });

/** Documenten bij een aanvraag jeugdhulp voor de jeugdconsulent die haar heeft (R-042; ADR-0030). */
@Controller('jeugd/aanvragen/:id/documenten')
export class JeugddocumentenController {
  constructor(@Inject(JeugddocumentenBehandelen) private readonly documenten: JeugddocumentenBehandelen) {}

  @Post()
  @HttpCode(201)
  @ToegangInUseCase()
  voegToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<JeugddocumentVoorDeConsulent> {
    const aanvraag = leesId(id);
    const { soort, inhoud } = lees(documentSchema, body);
    return metHttpFout(() => this.documenten.voegToe(gebruiker, aanvraag, { soort, inhoud: uitBase64(inhoud) }));
  }

  @Get()
  @ToegangInUseCase()
  lijst(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<JeugddocumentenVoorDeConsulent> {
    const aanvraag = leesId(id);
    return metHttpFout(() => this.documenten.lijst(gebruiker, aanvraag));
  }

  @Get(':document')
  @ToegangInUseCase()
  async haal(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const [aanvraag, nummer] = [leesId(id), leesId(document)];
    return alsBijlage(antwoord, await metHttpFout(() => this.documenten.haal(gebruiker, aanvraag, nummer)));
  }

  /** 409 als het al is vrijgegeven; intrekken bestaat niet. */
  @Post(':document/vrijgeven')
  @HttpCode(200)
  @ToegangInUseCase()
  geefVrij(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
  ): Promise<JeugddocumentVoorDeConsulent> {
    const [aanvraag, nummer] = [leesId(id), leesId(document)];
    return metHttpFout(() => this.documenten.geefVrij(gebruiker, aanvraag, nummer));
  }
}
