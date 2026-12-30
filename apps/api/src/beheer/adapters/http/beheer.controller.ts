import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { z } from 'zod';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import { HuidigeGebruiker, Rollen } from '../../../authenticatie/decorators.js';
import type { Gebruiker } from '../../../authenticatie/token-controle.js';
import { DOMEINEN, type Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import { ROLLEN_IN_EEN_TEAM } from '../../../autorisatie/domain/teamrollen.js';
import { AanbodBeheren, type Aanbodoverzicht, type Gewijzigd } from '../../application/aanbod-beheren.js';
import { type Inrichting, InrichtingBekijken } from '../../application/inrichting-bekijken.js';
import {
  OndertekeningBeheren,
  type Ondertekeningsoverzicht,
  type Ondertekeningstand,
} from '../../application/ondertekening-beheren.js';
import {
  type BeheerMedewerker,
  type BeheerMedewerkers,
  type BeheerTeam,
  type BeheerTeamMetWijzigingen,
  type BeheerTeams,
  TeamsBeheren,
} from '../../application/teams-beheren.js';
import {
  VerdeelregelBeheren,
  type Verdeeloverzicht,
  type Verdeelstand,
} from '../../application/verdeelregel-beheren.js';
import {
  type Signaalgrenzen,
  SignaalgrenzenBeheren,
  type Signaalgrensstand,
} from '../../application/signaalgrenzen-beheren.js';
import { type Wijkkoppeling, WijkenBeheren, type Wijkoverzicht } from '../../application/wijken-beheren.js';
import { GebruikBeheren, type Gebruiksoverzicht } from '../../application/gebruik-beheren.js';
import { type Controles, ControlesBeheren, type Controlestand } from '../../application/controles-beheren.js';
import { type Controle, CONTROLES } from '../../../controle/domain/controle.js';
import type { Controlegevolgen } from '../../domain/controle-wijzigen.js';
import { SOORTEN_VOORSTEL, type Voorstelgevolgen } from '../../domain/voorstel.js';
import { lees, leesNummer, metHttpFout, redenSchema } from './http.js';
import { TERMIJNEN, type Termijn } from '../../../signaalgrens/domain/signaalgrens.js';
import type { Signaalgevolgen } from '../../domain/signaalgrens-wijzigen.js';
import { VERDEELKEUZES, type Verdeelgevolgen } from '../../domain/verdeelregel-wijzigen.js';
import type { Aanbodwijziging, Gevolgen } from '../../domain/aanbod-wijzigen.js';
import { MEDEWERKER_ID } from '../../domain/beheer.js';

// De routes van het beheer (R-023, ADR-0035, BH9 A). Alleen de rol `beheerder` (@Rollen): zonder die rol 403 zonder
// auditregel (BE-S1, T6). Invoer aan de grens met Zod (security.md): een vormfout 400 zonder auditregel (ADR-0020,
// aanvulling 2026-11-13). Of de inhoud klopt, toetst de use case: 404 of 422 met een auditregel (BE-R2). Het team-ID
// mag in de URL: de beheerder ziet alle teams van de gemeente, dus een 404 verraadt niets (BH9). De gemeente komt uit
// het token, nooit uit de URL (BE-S2).

const teamIdSchema = z.string().regex(/^[A-Za-z0-9-]{1,64}$/);
const medewerkerIdSchema = z.string().regex(MEDEWERKER_ID);
// Alleen de lengte aan de grens; leeg of alleen spaties is een fout in de inhoud (422 met een auditregel).
const naamSchema = z.object({ naam: z.string().max(1000) }).strict();
// Zonder domein een team van de Wmo (ADR-0042). Of een rol bij het domein van het team past, toetst de use case (422).
const teamSchema = z.object({ naam: z.string().max(1000), domein: z.enum(DOMEINEN).optional() }).strict();
const lidSchema = z.object({ medewerker: medewerkerIdSchema, rol: z.enum(ROLLEN_IN_EEN_TEAM) }).strict();
const medewerkerSchema = z.object({ id: medewerkerIdSchema, naam: z.string().max(1000) }).strict();
const wijkcodeSchema = z.string().regex(/^\d{4}[0-9A-Z]{2}$/);
const domeinSchema = z.enum(DOMEINEN);
const ingangsdagSchema = z.object({ ingangsdag: z.iso.date().transform(kalenderdatum) }).strict();
const ondertekeningSchema = ingangsdagSchema
  .extend({ functie: z.string().max(1000), mandaatbesluit: z.string().max(1000) })
  .strict();
// Het ID van een aanbieder of voorziening (migratie 0032), en tekst waarvan de use case toetst of ze klopt.
const aanbodIdSchema = z.string().regex(/^[a-z][a-z0-9-]{0,62}$/);
const tekstSchema = z.string().max(1000);
const dagSchema = z.iso.date().transform(kalenderdatum);
const verdeelwensSchema = z.object({ soort: z.enum(VERDEELKEUZES), ingangsdag: dagSchema }).strict();
// Een heel aantal; of het tussen de laagste en de hoogste ligt, toetst de use case (422).
const grenswensSchema = z.object({ dagen: z.int(), ingangsdag: dagSchema }).strict();
const termijnSchema = z.enum(TERMIJNEN);
const controleSchema = z.enum(CONTROLES);
const voorstelwensSchema = z.object({ soort: z.enum(SOORTEN_VOORSTEL), ingangsdag: dagSchema }).strict();
const tellenSchema = z.object({ tellen: z.boolean() }).strict();
// De laatste versie die de beheerder zag: anders overschrijft de een de ander.
const versieSchema = z.int().min(0);
const productvanSchema = z.discriminatedUnion('domein', [
  z.object({ domein: z.literal('wmo'), voorziening: aanbodIdSchema }).strict(),
  z.object({ domein: z.literal('jeugd'), aanbieder: aanbodIdSchema }).strict(),
]);
const wmoproduct = { aanbieder: aanbodIdSchema, categorie: tekstSchema, code: tekstSchema, ingangsdag: dagSchema };
const aanbodwijzigingSchema = z.discriminatedUnion('soort', [
  z.object({ soort: z.literal('aanbieder toevoegen'), naam: tekstSchema, agbCode: tekstSchema }).strict(),
  z.object({ soort: z.literal('aanbieder hernoemen'), aanbieder: aanbodIdSchema, naam: tekstSchema }).strict(),
  z
    .object({ soort: z.literal('laatste dag aanbieder'), aanbieder: aanbodIdSchema, laatsteDag: dagSchema.nullable() })
    .strict(),
  z.object({ soort: z.literal('voorziening toevoegen'), naam: tekstSchema, ...wmoproduct }).strict(),
  z.object({ soort: z.literal('voorziening hernoemen'), voorziening: aanbodIdSchema, naam: tekstSchema }).strict(),
  z.object({ soort: z.literal('product wijzigen'), voorziening: aanbodIdSchema, ...wmoproduct }).strict(),
  z
    .object({
      soort: z.literal('jeugdproduct wijzigen'),
      aanbieder: aanbodIdSchema,
      code: tekstSchema,
      ingangsdag: dagSchema,
    })
    .strict(),
  z
    .object({ soort: z.literal('laatste dag product'), van: productvanSchema, laatsteDag: dagSchema.nullable() })
    .strict(),
  z.object({ soort: z.literal('geplande wijziging intrekken'), van: productvanSchema, ingangsdag: dagSchema }).strict(),
]) satisfies z.ZodType<Aanbodwijziging>;
const leesDomein = (waarde: unknown): Domein => lees(domeinSchema, waarde, 'Onbekend domein');
const leesTermijn = (waarde: unknown): Termijn => lees(termijnSchema, waarde, 'Onbekende termijn');

const leesControle = (waarde: unknown): Controle => lees(controleSchema, waarde, 'Onbekende controle');

@Controller('beheer')
@Rollen('beheerder')
export class BeheerController {
  constructor(
    @Inject(TeamsBeheren) private readonly beheer: TeamsBeheren,
    @Inject(InrichtingBekijken) private readonly bekijken: InrichtingBekijken,
    @Inject(OndertekeningBeheren) private readonly ondertekeningen: OndertekeningBeheren,
    @Inject(AanbodBeheren) private readonly aanbodbeheer: AanbodBeheren,
    @Inject(VerdeelregelBeheren) private readonly verdeelregels: VerdeelregelBeheren,
    @Inject(SignaalgrenzenBeheren) private readonly grenzen: SignaalgrenzenBeheren,
    @Inject(ControlesBeheren) private readonly controlebeheer: ControlesBeheren,
    @Inject(WijkenBeheren) private readonly wijkbeheer: WijkenBeheren,
    @Inject(GebruikBeheren) private readonly gebruikbeheer: GebruikBeheren,
  ) {}

  /** Hoe de gemeente is ingericht, alleen om te lezen (R-050, AUD-014). */
  @Get('inrichting')
  inrichting(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Inrichting> {
    return metHttpFout(() => this.bekijken.inrichting(gebruiker));
  }

  /** Wie een besluit van dit domein ondertekent: nu, gepland en wat er veranderde (R-074). */
  @Get('inrichting/ondertekening/:domein')
  ondertekening(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('domein') domein: unknown,
  ): Promise<Ondertekeningsoverzicht> {
    const van = leesDomein(domein);
    return metHttpFout(() => this.ondertekeningen.bekijken(gebruiker, van));
  }

  @Post('inrichting/ondertekening/:domein')
  @HttpCode(200)
  wijzigOndertekening(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('domein') domein: unknown,
    @Body() body: unknown,
  ): Promise<Ondertekeningstand> {
    const van = leesDomein(domein);
    const invoer = lees(ondertekeningSchema, body);
    return metHttpFout(() => this.ondertekeningen.wijzig(gebruiker, van, invoer));
  }

  @Post('inrichting/ondertekening/:domein/intrekken')
  @HttpCode(200)
  trekOndertekeningIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('domein') domein: unknown,
    @Body() body: unknown,
  ): Promise<Ondertekeningstand> {
    const van = leesDomein(domein);
    const { ingangsdag } = lees(ingangsdagSchema, body);
    return metHttpFout(() => this.ondertekeningen.trekIn(gebruiker, van, ingangsdag));
  }

  /** Welke aanbieder welke hulp levert: nu, gepland en wat er veranderde (R-075). */
  @Get('inrichting/aanbod')
  aanbod(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Aanbodoverzicht> {
    return metHttpFout(() => this.aanbodbeheer.bekijken(gebruiker));
  }

  @Post('inrichting/aanbod')
  @HttpCode(200)
  wijzigAanbod(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Gewijzigd> {
    const wijziging = lees(aanbodwijzigingSchema, body);
    return metHttpFout(() => this.aanbodbeheer.wijzig(gebruiker, wijziging));
  }

  /** Wat dezelfde wijziging zou doen, zonder haar vast te leggen. */
  @Post('inrichting/aanbod/gevolgen')
  @HttpCode(200)
  gevolgen(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Gevolgen> {
    const wijziging = lees(aanbodwijzigingSchema, body);
    return metHttpFout(() => this.aanbodbeheer.gevolgen(gebruiker, wijziging));
  }

  /** Hoe een team van de Wmo nieuwe meldingen verdeelt: nu, gepland en wat er veranderde (R-076). */
  @Get('inrichting/verdeelregel/:team')
  verdeelregel(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('team') team: unknown): Promise<Verdeeloverzicht> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    return metHttpFout(() => this.verdeelregels.bekijken(gebruiker, id));
  }

  @Post('inrichting/verdeelregel/:team')
  @HttpCode(200)
  kiesVerdeelregel(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<Verdeelstand> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    const keuze = lees(verdeelwensSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.verdeelregels.kies(gebruiker, id, keuze));
  }

  /** Wat dezelfde keuze zou doen met de meldingen die er nu liggen, zonder haar vast te leggen. */
  @Post('inrichting/verdeelregel/:team/gevolgen')
  @HttpCode(200)
  verdeelgevolgen(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<Verdeelgevolgen> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    const wens = lees(verdeelwensSchema, body);
    return metHttpFout(() => this.verdeelregels.gevolgen(gebruiker, id, wens));
  }

  @Post('inrichting/verdeelregel/:team/intrekken')
  @HttpCode(200)
  trekVerdeelregelIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<Verdeelstand> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    const gepland = lees(ingangsdagSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.verdeelregels.trekIn(gebruiker, id, gepland));
  }

  /** Vanaf hoeveel dagen een termijn op `let op` staat: nu, gepland en wat er veranderde (R-077). */
  @Get('inrichting/signaalgrenzen')
  signaalgrenzen(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Signaalgrenzen> {
    return metHttpFout(() => this.grenzen.bekijken(gebruiker));
  }

  @Post('inrichting/signaalgrenzen/:termijn')
  @HttpCode(200)
  kiesSignaalgrens(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('termijn') termijn: unknown,
    @Body() body: unknown,
  ): Promise<Signaalgrensstand> {
    const van = leesTermijn(termijn);
    const keuze = lees(grenswensSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.grenzen.kies(gebruiker, van, keuze));
  }

  /** Hoeveel zaken er met deze grens op `let op` zouden staan, zonder haar vast te leggen. */
  @Post('inrichting/signaalgrenzen/:termijn/gevolgen')
  @HttpCode(200)
  signaalgevolgen(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('termijn') termijn: unknown,
    @Body() body: unknown,
  ): Promise<Signaalgevolgen> {
    const van = leesTermijn(termijn);
    const wens = lees(grenswensSchema, body);
    return metHttpFout(() => this.grenzen.gevolgen(gebruiker, van, wens));
  }

  @Post('inrichting/signaalgrenzen/:termijn/intrekken')
  @HttpCode(200)
  trekSignaalgrensIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('termijn') termijn: unknown,
    @Body() body: unknown,
  ): Promise<Signaalgrensstand> {
    const van = leesTermijn(termijn);
    const gepland = lees(ingangsdagSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.grenzen.trekIn(gebruiker, van, gepland));
  }

  /** Welk team de meldingen uit elke wijk krijgt: nu, gepland en wat er veranderde (R-082). */
  @Get('inrichting/wijken')
  wijken(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Wijkoverzicht> {
    return metHttpFout(() => this.wijkbeheer.bekijken(gebruiker));
  }

  /** Met team null hoort de wijk vanaf de ingangsdag bij geen team. */
  @Post('inrichting/wijken/:wijkcode')
  @HttpCode(200)
  koppelWijk(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('wijkcode') wijkcode: unknown,
    @Body() body: unknown,
  ): Promise<Wijkkoppeling> {
    const van = lees(wijkcodeSchema, wijkcode);
    const schema = ingangsdagSchema.extend({ team: teamIdSchema.nullable(), versie: versieSchema }).strict();
    const wens = lees(schema, body);
    return metHttpFout(() => this.wijkbeheer.koppel(gebruiker, van, wens));
  }

  @Post('inrichting/wijken/:wijkcode/intrekken')
  @HttpCode(200)
  trekWijkkoppelingIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('wijkcode') wijkcode: unknown,
    @Body() body: unknown,
  ): Promise<Wijkkoppeling> {
    const van = lees(wijkcodeSchema, wijkcode);
    const gepland = lees(ingangsdagSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.wijkbeheer.trekIn(gebruiker, van, gepland));
  }

  /** Of de gemeente telt welke schermen gebruikt worden, en de aantallen per maand (R-087). */
  @Get('inrichting/gebruik')
  gebruik(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Gebruiksoverzicht> {
    return metHttpFout(() => this.gebruikbeheer.bekijken(gebruiker));
  }

  /** Aan of uit, meteen; uitzetten gooit de tellers weg. */
  @Post('inrichting/gebruik')
  @HttpCode(200)
  zetGebruikTellen(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<Gebruiksoverzicht> {
    const { tellen } = lees(tellenSchema, body);
    return metHttpFout(() => this.gebruikbeheer.zet(gebruiker, tellen));
  }

  /** Welke controles er aan staan: nu, gepland en wat er veranderde (R-078). */
  @Get('inrichting/controles')
  controles(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<Controles> {
    return metHttpFout(() => this.controlebeheer.bekijken(gebruiker));
  }

  /** Alleen aan: uitzetten vraagt een tweede persoon (R-079), en gaat met een voorstel. */
  @Post('inrichting/controles/:controle/aanzetten')
  @HttpCode(200)
  zetControleAan(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('controle') controle: unknown,
    @Body() body: unknown,
  ): Promise<Controlestand> {
    const van = leesControle(controle);
    const wens = lees(ingangsdagSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.controlebeheer.zetAan(gebruiker, van, wens));
  }

  /** Hoeveel aangeboden besluiten er vervallen als deze controle aangaat, zonder haar aan te zetten. */
  @Post('inrichting/controles/:controle/gevolgen')
  @HttpCode(200)
  controlegevolgen(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('controle') controle: unknown,
    @Body() body: unknown,
  ): Promise<Controlegevolgen> {
    const van = leesControle(controle);
    const { ingangsdag } = lees(ingangsdagSchema, body);
    return metHttpFout(() => this.controlebeheer.gevolgen(gebruiker, van, ingangsdag));
  }

  /** Een geplande "uit" weghalen; dan blijft de controle aan (R-079). */
  @Post('inrichting/controles/:controle/intrekken')
  @HttpCode(200)
  trekControleIn(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('controle') controle: unknown,
    @Body() body: unknown,
  ): Promise<Controlestand> {
    const van = leesControle(controle);
    const gepland = lees(ingangsdagSchema.extend({ versie: versieSchema }).strict(), body);
    return metHttpFout(() => this.controlebeheer.trekIn(gebruiker, van, gepland));
  }

  /** Voorstellen om een controle uit te zetten; er verandert pas iets als een goedkeurder het goedkeurt (R-079). */
  @Post('inrichting/controles/:controle/voorstellen')
  @HttpCode(201)
  stelVoor(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('controle') controle: unknown,
    @Body() body: unknown,
  ): Promise<Controlestand> {
    const van = leesControle(controle);
    const wens = lees(voorstelwensSchema.extend({ versie: versieSchema, waarom: redenSchema }).strict(), body);
    return metHttpFout(() => this.controlebeheer.stelVoor(gebruiker, { controle: van, ...wens }));
  }

  /** Wat er gebeurt als dit voorstel doorgaat, zonder het te doen. */
  @Post('inrichting/controles/:controle/voorstellen/gevolgen')
  @HttpCode(200)
  voorstelgevolgen(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('controle') controle: unknown,
    @Body() body: unknown,
  ): Promise<Voorstelgevolgen> {
    const van = leesControle(controle);
    const wens = lees(voorstelwensSchema, body);
    return metHttpFout(() => this.controlebeheer.voorstelgevolgen(gebruiker, { controle: van, ...wens }));
  }

  /** Een open voorstel, ook dat van een collega. */
  @Post('voorstellen/:nummer/intrekken')
  @HttpCode(200)
  trekVoorstelIn(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('nummer') nummer: unknown): Promise<Controlestand> {
    const van = leesNummer(nummer);
    return metHttpFout(() => this.controlebeheer.trekVoorstelIn(gebruiker, van));
  }

  @Get('teams')
  teams(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<BeheerTeams> {
    return metHttpFout(() => this.beheer.teams(gebruiker));
  }

  /** Eén team met zijn leden en de laatste wijzigingen (AUD-075). */
  @Get('teams/:team')
  team(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('team') team: unknown): Promise<BeheerTeamMetWijzigingen> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    return metHttpFout(() => this.beheer.team(gebruiker, id));
  }

  @Get('medewerkers')
  medewerkers(@HuidigeGebruiker() gebruiker: Gebruiker): Promise<BeheerMedewerkers> {
    return metHttpFout(() => this.beheer.medewerkers(gebruiker));
  }

  @Post('teams')
  @HttpCode(201)
  maakTeam(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<BeheerTeam> {
    const invoer = lees(teamSchema, body);
    return metHttpFout(() => this.beheer.maakTeam(gebruiker, invoer));
  }

  @Put('teams/:team/naam')
  hernoemTeam(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<BeheerTeam> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    const invoer = lees(naamSchema, body);
    return metHttpFout(() => this.beheer.hernoemTeam(gebruiker, id, invoer));
  }

  /** Dit team krijgt voortaan de nieuwe zaken van zijn domein (AUD-017). */
  @Post('teams/:team/nieuwe-zaken')
  @HttpCode(200)
  laatOntvangen(@HuidigeGebruiker() gebruiker: Gebruiker, @Param('team') team: unknown): Promise<BeheerTeam> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    return metHttpFout(() => this.beheer.laatOntvangen(gebruiker, id));
  }

  @Post('teams/:team/leden')
  @HttpCode(200)
  voegLidToe(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<BeheerTeam> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    const invoer = lees(lidSchema, body);
    return metHttpFout(() => this.beheer.voegLidToe(gebruiker, id, invoer));
  }

  @Post('teams/:team/leden/beeindigen')
  @HttpCode(200)
  beeindigLid(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('team') team: unknown,
    @Body() body: unknown,
  ): Promise<BeheerTeam> {
    const id = lees(teamIdSchema, team, 'Ongeldig team-ID');
    const invoer = lees(lidSchema, body);
    return metHttpFout(() => this.beheer.beeindigLid(gebruiker, id, invoer));
  }

  @Post('medewerkers')
  @HttpCode(201)
  voegMedewerkerToe(@HuidigeGebruiker() gebruiker: Gebruiker, @Body() body: unknown): Promise<BeheerMedewerker> {
    const invoer = lees(medewerkerSchema, body);
    return metHttpFout(() => this.beheer.voegMedewerkerToe(gebruiker, invoer));
  }

  @Put('medewerkers/:medewerker/naam')
  wijzigNaam(
    @HuidigeGebruiker() gebruiker: Gebruiker,
    @Param('medewerker') medewerker: unknown,
    @Body() body: unknown,
  ): Promise<BeheerMedewerker> {
    const id = lees(medewerkerIdSchema, medewerker, 'Ongeldig medewerker-ID');
    const invoer = lees(naamSchema, body);
    return metHttpFout(() => this.beheer.wijzigNaam(gebruiker, id, invoer));
  }
}
