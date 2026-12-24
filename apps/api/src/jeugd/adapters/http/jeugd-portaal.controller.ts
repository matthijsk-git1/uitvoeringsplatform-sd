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
  Res,
  type StreamableFile,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { alsInwoner } from '../../../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { alsBijlage, type DownloadAntwoord } from '../../../documentinhoud/adapters/http/bijlage.js';
import { InzendingAlOntvangen } from '../../../inzending/inzending.js';
import { OngeldigEmailadres } from '../../../kennisgeving/application/eerste-voorkeur.js';
import { GeenInwoner } from '../../../personen/application/inwoner.js';
import {
  type EigenJeugdaanvraag,
  type EigenJeugdaanvraagDetail,
  EigenJeugdaanvragen,
} from '../../application/eigen-jeugdaanvragen.js';
import { JeugdstandPastNiet } from '../../application/eigen-aanvraag.js';
import { JeugdInstemmen } from '../../application/jeugd-instemmen.js';
import {
  type JeugdhulpAangevraagd,
  JeugdaanvraagGeweigerd,
  JeugdhulpAanvragen,
} from '../../application/jeugdhulp-aanvragen.js';
import { type JeugddocumentVoorDeOuder, JeugddocumentenVoorDeOuder } from '../../application/jeugddocumenten-ouder.js';
import { NietBeschikbaar } from '../../application/kinderen-toetsen.js';
import { type KindVoorDeOuder, KinderenTonen } from '../../application/kinderen-tonen.js';

// Invoer aan de grens altijd met Zod (security.md). Het kind is een sleutel uit de lijst van deze ouder, nooit een BSN
// (R-037; JG-S1): een extra veld geeft 400. De fout noemt nooit een waarde.
const aanvraagSchema = z
  .strictObject({
    kind: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    voorziening: z.string().min(1).max(64),
    hulpvraag: z.string().trim().min(1).max(4000),
    /** Uitdrukkelijk ingestemd met berichten via het portaal, voor deze aanvraag (B-007 art. 2:8). */
    instemmingPortaal: z.boolean().optional(),
    /** Dezelfde sleutel nog een keer is hetzelfde verzoek (ADR-0046). */
    inzending: z.uuid().optional(),
    /** Alleen de lengte; de use case toetst de vorm (422 met een auditregel, R-021 van wmo-melding). */
    emailadres: z.string().trim().min(1).max(400).optional(),
  })
  .refine(
    ({ emailadres, instemmingPortaal }) => emailadres === undefined || instemmingPortaal === true,
    'een e-mailadres vraagt instemming met berichten',
  );
const idSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);

function leesId(waarde: unknown): string {
  const id = idSchema.safeParse(waarde);
  if (!id.success) throw new BadRequestException('Ongeldig nummer');
  return id.data;
}

/** Mag niet, bestaat niet en "de bron zwijgt" geven dezelfde 404 (JG-I1); zonder reden en zonder gegevens. */
function alsHttpFout(fout: unknown): unknown {
  if (fout instanceof GeenInwoner) return new ForbiddenException();
  if (fout instanceof NietBeschikbaar) return new NotFoundException();
  if (fout instanceof JeugdstandPastNiet || fout instanceof InzendingAlOntvangen) {
    return new ConflictException({
      ...(new ConflictException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  if (fout instanceof JeugdaanvraagGeweigerd || fout instanceof OngeldigEmailadres) {
    return new UnprocessableEntityException({
      ...(new UnprocessableEntityException(fout.message).getResponse() as object),
      reden: fout.reden,
    });
  }
  return fout;
}

/**
 * Jeugd in het portaal van de ouder (R-037 tot en met R-039; ADR-0042, ADR-0043). Bij elk verzoek toetst de use case
 * opnieuw of deze ouder nu voor dit kind mag handelen.
 */
@Controller('portaal/jeugd')
export class JeugdPortaalController {
  constructor(
    @Inject(KinderenTonen) private readonly kinderen: KinderenTonen,
    @Inject(JeugdhulpAanvragen) private readonly aanvragen: JeugdhulpAanvragen,
    @Inject(EigenJeugdaanvragen) private readonly eigen: EigenJeugdaanvragen,
    @Inject(JeugdInstemmen) private readonly instemmen: JeugdInstemmen,
    @Inject(JeugddocumentenVoorDeOuder) private readonly documenten: JeugddocumentenVoorDeOuder,
  ) {}

  /** De kinderen voor wie deze ouder nu mag aanvragen; leeg als er geen zijn of de bron zwijgt. */
  @Get('kinderen')
  @Rollen('inwoner')
  toonKinderen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<KindVoorDeOuder[]> {
    return this.#metHttpFout(() => this.kinderen.toon(alsInwoner(gebruiker)));
  }

  /**
   * 201 met de ontvangstbevestiging, ook als dezelfde inzending nog een keer komt; 404 als het niet mag; 409 als er met die
   * sleutel al iets anders is ontvangen (ADR-0046); 422 met de reden als het zo niet kan.
   */
  @Post('aanvragen')
  @HttpCode(201)
  @Rollen('inwoner')
  vraagAan(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<JeugdhulpAangevraagd> {
    const invoer = aanvraagSchema.safeParse(body);
    if (!invoer.success) throw new BadRequestException('Ongeldige aanvraag');
    const { instemmingPortaal, ...rest } = invoer.data;
    return this.#metHttpFout(() =>
      this.aanvragen.vraagAan(alsInwoner(gebruiker), { ...rest, instemmingPortaal: instemmingPortaal === true }),
    );
  }

  /** De aanvragen die deze ouder deed, voor kinderen voor wie hij nu mag handelen. */
  @Get('aanvragen')
  @Rollen('inwoner')
  eigenAanvragen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<EigenJeugdaanvraag[]> {
    return this.#metHttpFout(() => this.eigen.bekijk(alsInwoner(gebruiker)));
  }

  @Get('aanvragen/:id')
  @Rollen('inwoner')
  eigenAanvraag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<EigenJeugdaanvraagDetail> {
    const aanvraag = leesId(id);
    return this.#metHttpFout(() => this.eigen.inzien(alsInwoner(gebruiker), aanvraag));
  }

  /** Later alsnog instemmen met berichten via het portaal. 204; 404 als het niet mag; 409 met de reden als het besluit vaststaat of de ouder al instemde. */
  @Post('aanvragen/:id/instemming')
  @HttpCode(204)
  @Rollen('inwoner')
  stemIn(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<void> {
    const aanvraag = leesId(id);
    return this.#metHttpFout(() => this.instemmen.stemIn(alsInwoner(gebruiker), aanvraag));
  }

  /** Alleen wat de gemeente vrijgaf (R-042). */
  @Get('aanvragen/:id/documenten')
  @Rollen('inwoner')
  gedeeldeDocumenten(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<JeugddocumentVoorDeOuder[]> {
    const aanvraag = leesId(id);
    return this.#metHttpFout(() => this.documenten.lijst(alsInwoner(gebruiker), aanvraag));
  }

  /** De inhoud als bijlage. Of deze ouder erbij mag, wordt ook na de lijst opnieuw getoetst (V-J24). */
  @Get('aanvragen/:id/documenten/:document')
  @Rollen('inwoner')
  async gedeeldDocument(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const [aanvraag, nummer] = [leesId(id), leesId(document)];
    return alsBijlage(
      antwoord,
      await this.#metHttpFout(() => this.documenten.haal(alsInwoner(gebruiker), aanvraag, nummer)),
    );
  }

  async #metHttpFout<T>(werk: () => Promise<T>): Promise<T> {
    try {
      return await werk();
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
