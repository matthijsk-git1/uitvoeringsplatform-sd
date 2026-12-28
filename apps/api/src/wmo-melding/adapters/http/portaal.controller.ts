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
  Put,
  Res,
  StreamableFile,
  UnprocessableEntityException,
} from '@nestjs/common';
import { z } from 'zod';
import { alsInwoner } from '../../../authenticatie/als-inwoner.js';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { parseBsn } from '../../../personen/domain/koppelen.js';
import {
  type BewaartermijnVoorDeInwoner,
  bewaartermijnVoorDeInwoner,
  Bewaringlezer,
} from '../../application/bewaring.js';
import {
  CorrectieInzien,
  type CorrectieVoorDeInwoner,
  CorrectieVragen,
  type Gevraagd,
} from '../../application/correctie-vragen.js';
import { type DocumentVoorDeInwoner, DocumentenVoorDeInwoner } from '../../application/documenten-inwoner.js';
import { Berichten, type VoorkeurVoorDeInwoner } from '../../application/berichten.js';
import { type EigenVerslag, EigenVerslagInzien } from '../../application/eigen-verslag-inzien.js';
import { type PlanOntvangen, PersoonlijkPlanIndienen } from '../../application/persoonlijk-plan.js';
import {
  type EigenGegevens,
  EigenGegevensInzien,
  GeenGegevensInDeBrp,
} from '../../application/eigen-gegevens-inzien.js';
import {
  type EigenMelding,
  EigenMeldingenBekijken,
  type EigenZaak,
  EigenZaakInzien,
} from '../../application/eigen-zaak-inzien.js';
import {
  type Ingediend,
  MeldingIndienen,
  type Meldinginvoer,
  NamensEenAnderUit,
  NamensZichzelf,
} from '../../application/melding-indienen.js';
import { GeenInwoner } from '../../../personen/application/inwoner.js';
import { InzendingAlOntvangen } from '../../../inzending/inzending.js';
import { MeldingNietGevonden } from '../../application/melding-inzien.js';
import { type Gereageerd, VerslagReageren } from '../../application/verslag-reageren.js';
import { RaadplegingenBekijken } from '../../application/raadplegingen-bekijken.js';
import type { Raadpleging } from '../../domain/raadpleging.js';
import { alsBijlage, type DownloadAntwoord } from '../../../documentinhoud/adapters/http/bijlage.js';
import { bsnInvoer } from './bsn-invoer.js';
import { alsHttpFout } from './werkvoorraad.controller.js';
import { OngeldigEmailadres } from '../../../kennisgeving/application/eerste-voorkeur.js';
import { BsnNietBevestigd } from '../../../personen/application/koppel-op-bsn.js';

// Invoer aan de grens altijd met Zod (security.md). Het BSN alleen in de body, nooit in de URL; een
// fout in de invoer geeft een vaste melding, zonder de waarden terug (ADR-0024 P4).
const tekst = (max: number) => z.string().trim().min(1).max(max);
const gegevensZonderBsn = z.strictObject({
  achternaam: tekst(200),
  voornamen: tekst(200),
  geboortedatum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  postcode: z.string().regex(/^\d{4} ?[A-Z]{2}$/),
  huisnummer: z.string().regex(/^\d{1,5}[A-Za-z0-9 -]{0,10}$/),
});
const meldingSchema = z
  .strictObject({
    hulpvraag: tekst(4000),
    /** Uitdrukkelijk ingestemd met berichten via het portaal (B-007 art. 2:8; ADR-0028). */
    instemmingPortaal: z.boolean().optional(),
    melding: z.discriminatedUnion('voor', [
      // `inzending`: dezelfde sleutel nog een keer is hetzelfde verzoek (ADR-0046). Namens een ander kent het portaal nog niet.
      // `emailadres`: hier alleen de lengte; de use case toetst de vorm (422 met een auditregel, R-021).
      z.strictObject({
        voor: z.literal('zichzelf'),
        inzending: z.uuid().optional(),
        emailadres: tekst(400).optional(),
      }),
      z.strictObject({
        voor: z.literal('ander'),
        cliënt: z.union([z.strictObject({ bsn: bsnInvoer }), z.strictObject({ gegevens: gegevensZonderBsn })]),
      }),
    ]),
  })
  .refine(
    ({ melding, instemmingPortaal }) =>
      instemmingPortaal === true || melding.voor === 'ander' || melding.emailadres === undefined,
    'een e-mailadres vraagt instemming met berichten',
  );
const meldingIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
// Alleen de vorm; of de antwoorden kloppen, toetst de use case (422 met een auditregel, R-015).
/** De versie van het verslag die de inwoner las (GC-209); een andere dan de laatste geeft 409. */
const gelezenVersie = z.int().positive().optional();
const reactieSchema = z.strictObject({
  versie: gelezenVersie,
  verslag: z.string().max(40).optional(),
  oplossing: z.string().max(40).optional(),
  aanvraag: z.string().max(40).optional(),
});
// Alleen de vorm; het type en de grootte toetst de use case (422 met een auditregel, R-020). De grote body
// mag alleen op deze route (grote-json.ts).
const planSchema = z.strictObject({
  inhoud: z
    .string()
    .max(7_000_000)
    .regex(/^[A-Za-z0-9+/]*={0,2}$/),
  /** Dezelfde sleutel nog een keer is hetzelfde plan (ADR-0046). */
  inzending: z.uuid().optional(),
});
// Alleen de vorm; of het adres klopt, toetst de use case (422 met een auditregel, R-021).
const voorkeurSchema = z.strictObject({
  adres: z.string().max(400).nullable().optional(),
  wilKennisgeving: z.boolean().optional(),
});
// Alleen de vorm; leeg of te lang toetst de use case (422 met een auditregel, R-017).
const correctieSchema = z.strictObject({
  versie: gelezenVersie,
  tekst: z.string().max(4_000).optional(),
  /** Dezelfde sleutel nog een keer is hetzelfde verzoek (ADR-0046). */
  inzending: z.uuid().optional(),
});

function leesMelding(body: unknown): Meldinginvoer {
  const uitkomst = meldingSchema.safeParse(body);
  if (!uitkomst.success) throw new BadRequestException('Ongeldige melding');
  const { hulpvraag, melding } = uitkomst.data;
  const instemmingPortaal = uitkomst.data.instemmingPortaal === true;
  if (melding.voor === 'zichzelf') return { hulpvraag, melding, instemmingPortaal };
  const { cliënt } = melding;
  return {
    hulpvraag,
    melding: { voor: 'ander', cliënt: 'bsn' in cliënt ? { bsn: parseBsn(cliënt.bsn) } : cliënt },
    instemmingPortaal,
  };
}

const alOntvangen = (fout: InzendingAlOntvangen): ConflictException =>
  new ConflictException({ ...(new ConflictException(fout.message).getResponse() as object), reden: fout.reden });

/**
 * Het portaal van de inwoner (R-007, ADR-0025, ADR-0026): de eigen gegevens, melden en de eigen zaken
 * inzien, alleen met de rol inwoner.
 */
@Controller('portaal')
export class PortaalController {
  constructor(
    @Inject(MeldingIndienen) private readonly melden: MeldingIndienen,
    @Inject(EigenZaakInzien) private readonly zaak: EigenZaakInzien,
    @Inject(EigenMeldingenBekijken) private readonly meldingen: EigenMeldingenBekijken,
    @Inject(EigenGegevensInzien) private readonly gegevens: EigenGegevensInzien,
    @Inject(EigenVerslagInzien) private readonly verslag: EigenVerslagInzien,
    @Inject(VerslagReageren) private readonly reageren: VerslagReageren,
    @Inject(CorrectieVragen) private readonly correctieVragen: CorrectieVragen,
    @Inject(CorrectieInzien) private readonly correctieInzien: CorrectieInzien,
    @Inject(DocumentenVoorDeInwoner) private readonly documenten: DocumentenVoorDeInwoner,
    @Inject(PersoonlijkPlanIndienen) private readonly plan: PersoonlijkPlanIndienen,
    @Inject(Berichten) private readonly berichten: Berichten,
    @Inject(RaadplegingenBekijken) private readonly raadplegingen: RaadplegingenBekijken,
    @Inject(Bewaringlezer) private readonly bewaring: Bewaringlezer,
  ) {}

  /** De eigen gegevens uit de BRP, om vooraf in te vullen; 404 als de BRP het BSN niet kent. */
  @Get('mijn-gegevens')
  @Rollen('inwoner')
  async mijnGegevens(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<EigenGegevens> {
    try {
      return await this.gegevens.inzien(alsInwoner(gebruiker));
    } catch (fout) {
      if (fout instanceof GeenInwoner) throw new ForbiddenException();
      if (fout instanceof GeenGegevensInDeBrp) throw new NotFoundException();
      throw fout;
    }
  }

  /** De meldingen waarin de inwoner cliënt is, nieuwste eerst (P3). */
  @Get('meldingen')
  @Rollen('inwoner')
  async eigenMeldingen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<EigenMelding[]> {
    try {
      return await this.meldingen.bekijk(alsInwoner(gebruiker));
    } catch (fout) {
      if (fout instanceof GeenInwoner) throw new ForbiddenException();
      throw fout;
    }
  }

  /**
   * 201 met het ID van de melding, ook als dezelfde inzending nog een keer komt; 409 als er met die sleutel al iets anders is
   * ontvangen (ADR-0046); 422 als een opgegeven BSN niet te gebruiken is (RG10, RG12), of met een `reden` als de gemeente melden namens
   * een ander niet aanzette (R-007) of het e-mailadres geen geldige vorm heeft (R-021).
   */
  @Post('meldingen')
  @Rollen('inwoner')
  async indienen(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Ingediend> {
    try {
      return await this.melden.indienen(alsInwoner(gebruiker), leesMelding(body));
    } catch (fout) {
      if (fout instanceof GeenInwoner) throw new ForbiddenException();
      if (fout instanceof BsnNietBevestigd || fout instanceof NamensZichzelf) {
        throw new UnprocessableEntityException('Het BSN van de cliënt is niet te gebruiken');
      }
      if (fout instanceof NamensEenAnderUit || fout instanceof OngeldigEmailadres) {
        throw new UnprocessableEntityException({ message: fout.message, reden: fout.reden });
      }
      if (fout instanceof InzendingAlOntvangen) throw alOntvangen(fout);
      throw fout;
    }
  }

  /**
   * Alleen de cliënt; anders 404 met een auditregel (P3, P6). Daarna het criterium voor het bewaren erbij (R-034
   * van archief, ST8; B-020 art. 15 lid 1 onder d): hoe lang en op grond waarvan, zonder datum; null zolang de zaak
   * geen categorie heeft. Geen nieuwe raadpleging.
   */
  @Get('meldingen/:id')
  @Rollen('inwoner')
  async inzien(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<EigenZaak & { readonly bewaartermijn: BewaartermijnVoorDeInwoner | null }> {
    const meldingId = meldingIdSchema.safeParse(id);
    if (!meldingId.success) throw new BadRequestException('Ongeldig melding-ID');
    try {
      const zaak = await this.zaak.inzien(alsInwoner(gebruiker), meldingId.data);
      const bewaartermijn = bewaartermijnVoorDeInwoner(
        await this.bewaring.vanMelding(gebruiker.gemeente, meldingId.data),
      );
      return { ...zaak, bewaartermijn };
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      throw fout;
    }
  }

  /** Het verslag (R-014, ADR-0028): alleen de cliënt, alleen de laatste verstrekte versie; anders 404. */
  @Get('meldingen/:id/verslag')
  @Rollen('inwoner')
  async eigenVerslag(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('id') id: unknown): Promise<EigenVerslag> {
    const meldingId = meldingIdSchema.safeParse(id);
    if (!meldingId.success) throw new BadRequestException('Ongeldig melding-ID');
    try {
      return await this.verslag.inzien(alsInwoner(gebruiker), meldingId.data);
    } catch (fout) {
      if (fout instanceof MeldingNietGevonden) throw new NotFoundException();
      throw fout;
    }
  }

  /** Reageren op het verslag (R-015): alleen de cliënt, op de laatste verstrekte versie; 404, 409 of 422 anders. */
  @Post('meldingen/:id/verslag/reactie')
  @HttpCode(201)
  @Rollen('inwoner')
  async reageer(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Gereageerd> {
    const meldingId = meldingIdSchema.safeParse(id);
    if (!meldingId.success) throw new BadRequestException('Ongeldig melding-ID');
    const invoer = reactieSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldige reactie');
    try {
      return await this.reageren.reageren(alsInwoner(gebruiker), meldingId.data, invoer.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** Correctie vragen (R-017): alleen de cliënt, op de laatste verstrekte versie; 404, 409 of 422 anders. */
  @Post('meldingen/:id/verslag/correcties')
  @HttpCode(201)
  @Rollen('inwoner')
  async vraagCorrectie(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<Gevraagd> {
    const meldingId = meldingIdSchema.safeParse(id);
    if (!meldingId.success) throw new BadRequestException('Ongeldig melding-ID');
    const invoer = correctieSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig correctieverzoek');
    try {
      return await this.correctieVragen.vragen(alsInwoner(gebruiker), meldingId.data, invoer.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** Een eigen correctieverzoek met de afhandeling (R-017, GC-061): alleen de cliënt; anders 404. */
  @Get('meldingen/:id/verslag/correcties/:correctie')
  @Rollen('inwoner')
  async eigenCorrectie(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('correctie') correctie: unknown,
  ): Promise<CorrectieVoorDeInwoner> {
    const meldingId = meldingIdSchema.safeParse(id);
    const correctieId = meldingIdSchema.safeParse(correctie);
    if (!meldingId.success || !correctieId.success) throw new BadRequestException('Ongeldig ID');
    try {
      return await this.correctieInzien.inzien(alsInwoner(gebruiker), meldingId.data, correctieId.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** De vrijgegeven documenten (R-018): alleen de cliënt; anders 404. */
  @Get('meldingen/:id/documenten')
  @Rollen('inwoner')
  async eigenDocumenten(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
  ): Promise<DocumentVoorDeInwoner[]> {
    const meldingId = meldingIdSchema.safeParse(id);
    if (!meldingId.success) throw new BadRequestException('Ongeldig melding-ID');
    try {
      return await this.documenten.lijst(alsInwoner(gebruiker), meldingId.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** Eén vrijgegeven document, als bijlage (R-018): niet vrijgegeven of niet van jou 404 (GC-068). */
  @Get('meldingen/:id/documenten/:document')
  @Rollen('inwoner')
  async eigenDocument(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Param('document') document: unknown,
    @Res({ passthrough: true }) antwoord: DownloadAntwoord,
  ): Promise<StreamableFile> {
    const meldingId = meldingIdSchema.safeParse(id);
    const documentId = meldingIdSchema.safeParse(document);
    if (!meldingId.success || !documentId.success) throw new BadRequestException('Ongeldig ID');
    try {
      return alsBijlage(
        antwoord,
        await this.documenten.ophalen(alsInwoner(gebruiker), meldingId.data, documentId.data),
      );
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Een persoonlijk plan (R-020): alleen de cliënt; nooit geweigerd om de datum (R-VB3); 404 of 422 anders. Met `inzending` geeft
   * hetzelfde plan nog een keer hetzelfde antwoord, en een ander bestand 409 `al ontvangen` (ADR-0046).
   */
  @Post('meldingen/:id/persoonlijk-plan')
  @HttpCode(201)
  @Rollen('inwoner')
  async dienPlanIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('id') id: unknown,
    @Body() body: unknown,
  ): Promise<PlanOntvangen> {
    const meldingId = meldingIdSchema.safeParse(id);
    if (!meldingId.success) throw new BadRequestException('Ongeldig melding-ID');
    const invoer = planSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldig persoonlijk plan');
    try {
      return await this.plan.indienen(
        alsInwoner(gebruiker),
        meldingId.data,
        new Uint8Array(Buffer.from(invoer.data.inhoud, 'base64')),
        invoer.data.inzending,
      );
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /**
   * Wie zag mijn gegevens (R-024, ADR-0036): de raadplegingen van de eigen gegevens, per dag samengevat, zonder naam,
   * ID, team of tijdstip; één auditregel per opvraging.
   */
  @Get('raadplegingen')
  @Rollen('inwoner')
  async eigenRaadplegingen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Raadpleging[]> {
    try {
      return await this.raadplegingen.bekijk(alsInwoner(gebruiker));
    } catch (fout) {
      if (fout instanceof GeenInwoner) throw new ForbiddenException();
      throw fout;
    }
  }

  /**
   * De eigen voorkeur voor een kennisgeving per e-mail (B-007 art. 2:10 lid 1), met `opnieuwInstellen` na een
   * herstel (KG9).
   */
  @Get('kennisgeving')
  @Rollen('inwoner')
  async kennisgeving(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<VoorkeurVoorDeInwoner> {
    try {
      return await this.berichten.voorkeur(alsInwoner(gebruiker));
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }

  /** De voorkeur instellen: een adres, aan of uit; een kennisgeving willen zonder geldig adres 422. */
  @Put('kennisgeving')
  @Rollen('inwoner')
  async stelKennisgevingIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Body() body: unknown,
  ): Promise<VoorkeurVoorDeInwoner> {
    const invoer = voorkeurSchema.safeParse(body ?? {});
    if (!invoer.success) throw new BadRequestException('Ongeldige voorkeur');
    try {
      return await this.berichten.stelIn(alsInwoner(gebruiker), invoer.data);
    } catch (fout) {
      throw alsHttpFout(fout);
    }
  }
}
