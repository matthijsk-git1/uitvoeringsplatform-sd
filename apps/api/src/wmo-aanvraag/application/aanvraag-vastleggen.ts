import type { AuditRegel } from '../../audit/audittrail.js';
import { OngeldigeInvoer } from '../../wmo-melding/application/melding-herverdelen.js';
import type { MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import { eindeOnderzoekstermijn } from '../../wmo-melding/application/werkvoorraad-regel.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../../wmo-melding/domain/meldingsdatum.js';
import {
  aanvragenMogelijkOp,
  bevestigOntvangstAanvraag,
  NOG_NIET_MOGELIJK,
  type OntvangstbevestigingAanvraag,
  type Registratiefout,
  type Voorziening,
  type Weg,
} from '../domain/aanvraag.js';
import type { Intrekfout } from '../../intrekking/domain/intrekking.js';
import type { Doorstuurfout } from '../../zaakeinde/domain/doorsturen.js';
import type { Sluitfout } from '../../zaakeinde/domain/sluiten.js';
import type { Aanvraagopslag, OpgeslagenAanvraag } from './aanvraagopslag.js';
import { StandVeranderd } from './dossier.js';

// R-025: wat aanvragen in het portaal en registreren door de consulent delen. De toegang toetst elke use case zelf,
// vóór deze stappen; hier de regels die voor beide wegen gelden, in de volgorde van R-025: één aanvraag per melding
// (PL2, `alAangevraagd`), een voorziening uit de lijst (PL3), R-016 op de aanvraagdatum, dan schrijven.

/** Bij deze melding hoort al een aanvraag (PL2): 409. */
export class AlAangevraagd extends Error {
  constructor(readonly aanvraag: string) {
    super('Bij deze melding is al een aanvraag gedaan');
    this.name = 'AlAangevraagd';
  }
}

export type Weigerreden =
  | 'aanvragen nog niet mogelijk'
  | 'onbekende voorziening'
  | 'geen cliënt bij de melding'
  | Registratiefout
  /** Bij intrekken (R-048). */
  | 'geen aanvraag'
  | Intrekfout
  /** Bij doorsturen (R-091) en sluiten (R-092). */
  | Doorstuurfout
  | Sluitfout;

/** De aanvraag kan niet (422), met een vaste reden naast de zin; nooit gegevens van de melding of de persoon. */
export class AanvraagGeweigerd extends OngeldigeInvoer {
  constructor(
    readonly reden: Weigerreden,
    readonly uitleg: string = reden,
  ) {
    super(reden);
    this.name = 'AanvraagGeweigerd';
  }
}

/** Het antwoord op een aanvraag: wat de ontvangstbevestiging noemt (R-025; B-007 art. 2:17). */
export interface Aangevraagd {
  readonly id: string;
  readonly melding: string;
  readonly bevestiging: OntvangstbevestigingAanvraag;
}

/** Vaste velden van het antwoord; een test bewaakt ze. */
export const AANGEVRAAGD_VELDEN = ['id', 'melding', 'bevestiging'] as const satisfies readonly (keyof Aangevraagd)[];

export type Uitkomst = { readonly gelukt: Aangevraagd } | { readonly weigering: Error; readonly aanvraag?: string };

export interface TeLeggenAanvraag {
  readonly id: string;
  /** Het ID uit de invoer; of het in de lijst staat, toetst `legAanvraagVast`. */
  readonly voorziening: string | undefined;
  readonly aanvraagdatum: Kalenderdatum;
  readonly weg: Weg;
  readonly ontvangenOp: string | null;
  readonly geregistreerdOp: string | null;
  readonly geregistreerdDoor: string | null;
  /** De cliënt: voor wie het bericht is. */
  readonly cliënt: string;
  /**
   * Het tijdstip waarop de cliënt bij deze aanvraag alsnog instemt met berichten via het portaal (besluit 9), of
   * undefined als hij dat niet doet. Alleen in het portaal: de cliënt verklaart het zelf (B-007 art. 2:8).
   */
  readonly instemmingPortaalOp?: string | undefined;
  /** Het ID en het tijdstip van het bericht, als de cliënt instemde met het portaal. */
  readonly bericht: { readonly id: string; readonly toegankelijkOp: string };
  /** De auditregel bij het slagen; het object is de nieuwe aanvraag. */
  readonly audit: (objecttype: 'aanvraag', objectId: string) => AuditRegel;
}

/** PL2: is er al een aanvraag bij deze melding, dan de weigering (409) met het ID van die aanvraag. */
export async function alAangevraagd(
  opslag: Aanvraagopslag,
  melding: string,
): Promise<{ readonly weigering: Error; readonly aanvraag: string } | undefined> {
  const bestaande = await opslag.aanvraagBij(melding);
  return bestaande === undefined ? undefined : { weigering: new AlAangevraagd(bestaande.id), aanvraag: bestaande.id };
}

/**
 * Legt de aanvraag vast binnen de transactie die de melding al vergrendelde, of geeft de weigering. De aanroeper
 * toetste al dat er nog geen aanvraag is (`alAangevraagd`). Schrijft bij
 * het slagen de aanvraag, zo nodig het heropenen en het bericht, en de auditregel; de auditregel van een weigering schrijft de
 * aanroeper (die kent de handeling).
 */
export async function legAanvraagVast(
  opslag: Aanvraagopslag,
  melding: MeldingGegevens & { readonly eersteVerstrekking: string | null },
  nieuw: TeLeggenAanvraag,
): Promise<Uitkomst> {
  const einde = await opslag.eindeVan(melding.id);
  if (einde?.soort === 'doorgestuurd') return { weigering: new StandVeranderd('doorgestuurd') };
  const voorziening: Voorziening | undefined =
    nieuw.voorziening === undefined ? undefined : await opslag.voorziening(nieuw.voorziening);
  if (voorziening === undefined) return { weigering: new AanvraagGeweigerd('onbekende voorziening') };

  // R-016 op de aanvraagdatum (B-001 art. 2.3.2 lid 9); het onderzoek is uitgevoerd op de dag van de eerste
  // verstrekking van het verslag, in Nederlandse tijd (R-013).
  const mogelijk = aanvragenMogelijkOp(
    nieuw.aanvraagdatum,
    melding.eersteVerstrekking === null ? null : meldingsdatumUit(melding.eersteVerstrekking),
    eindeOnderzoekstermijn(kalenderdatum(melding.meldingsdatum)),
  );
  if (!mogelijk.mogelijk) {
    return { weigering: new AanvraagGeweigerd('aanvragen nog niet mogelijk', NOG_NIET_MOGELIJK) };
  }

  const aanvraag: OpgeslagenAanvraag = {
    id: nieuw.id,
    melding: melding.id,
    voorziening,
    aanvraagdatum: nieuw.aanvraagdatum,
    weg: nieuw.weg,
    ontvangenOp: nieuw.ontvangenOp,
    geregistreerdOp: nieuw.geregistreerdOp,
    geregistreerdDoor: nieuw.geregistreerdDoor,
  };
  const bevestiging = bevestigOntvangstAanvraag(aanvraag);
  await opslag.voegAanvraagToe(aanvraag);
  // R-092: een aanvraag bij een gesloten zaak opent haar weer; de inwoner hoeft niet opnieuw te melden.
  if (einde?.soort === 'gesloten') {
    const heropening = { ...nieuw.audit('aanvraag', aanvraag.id), handeling: 'zaak heropenen' };
    await opslag.voegSluithandelingToe(melding.id, {
      volgnummer: (await opslag.sluithandelingen(melding.id)).length + 1,
      handeling: 'heropend',
      bijAanvraag: true,
      door: heropening.actor,
      op: nieuw.bericht.toegankelijkOp,
    });
    await opslag.schrijfAudit({ ...heropening, objecttype: 'melding', objectId: melding.id });
  }
  // Alsnog instemmen bij het aanvragen (besluit 9): pas nu de aanvraag slaagt, en alleen als de cliënt nog niet
  // instemde. Hoort bij de handeling aanvragen; geen eigen auditregel (zoals bij het melden, ADR-0028).
  if (nieuw.instemmingPortaalOp !== undefined && !(await opslag.heeftInstemming(nieuw.cliënt))) {
    await opslag.voegInstemmingBijAanvragenToe(nieuw.cliënt, nieuw.instemmingPortaalOp);
  }
  // De bevestiging als bericht alleen als de cliënt instemde met berichten via het portaal (B-007 art. 2:8; R-021).
  if (await opslag.heeftInstemming(nieuw.cliënt)) {
    await opslag.voegAanvraagberichtToe({
      id: nieuw.bericht.id,
      persoon: nieuw.cliënt,
      melding: melding.id,
      soort: 'ontvangstbevestiging aanvraag',
      inhoud: bevestiging,
      toegankelijkOp: nieuw.bericht.toegankelijkOp,
      beslissingTot: bevestiging.beslistermijn.einddatum,
    });
  }
  await opslag.schrijfAudit(nieuw.audit('aanvraag', aanvraag.id));
  return { gelukt: { id: aanvraag.id, melding: melding.id, bevestiging } };
}
