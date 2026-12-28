import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import {
  type Contactmomentinvoer,
  type Contactonderwerp,
  type Kanaal,
  toetsContactmoment,
} from '../domain/contactmoment.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { meldingsdatumUit } from '../domain/meldingsdatum.js';
import { bevestigOntvangst, type Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { OngeldigeInvoer } from './melding-herverdelen.js';
import { MeldingNietGevonden } from './melding-inzien.js';
import type { PersoonKoppelen } from './persoon-koppelen.js';
import type { Medewerker } from './poorten.js';
import { metNieuwePoging, type Transacties } from './zaakopslag.js';

// R-019 Contactmoment (docs/context/wmo-melding/regels.md; R-VB2 en de besluiten voor de bouw in
// besluiten-briefing-b.md). Een consulent legt het vast; de rol beslist, want een contactmoment heeft geen
// toewijzing. Dat is een bewuste uitzondering op "nooit op rol alleen" (security.md), ook voor registreren van
// het contactmoment van een collega; het orakel bij een onbekend BSN is een geaccepteerd risico, traceerbaar
// via de auditregel bij de weigering (ADR-0032; docs/dreigingsmodel/contactmoment.md, CM1 en CM2).
// - Vastleggen (GC-033): kanaal, onderwerp en tijdstip, geen vrije tekst. Anoniem: geen persoonsgegevens,
//   dus geen auditregel. Met een BSN: alleen een persoon die de gemeente al kent, met één auditregel
//   `contactmoment vastleggen` en doel `contact vastleggen`; anders 422 (de consulent legt het anoniem vast).
// - Registreren als melding (GC-034): het contactmoment was al een melding. De melding krijgt het tijdstip
//   van het contactmoment als ontvangsttijdstip, dus de meldingsdatum van toen (besluit B4); de koppeling
//   van de cliënt doet de systeemactor (R-006); één auditregel `registreren als melding` op de melding, met
//   doel `melding ontvangen`. Daarna verdelen, zoals elke nieuwe melding (R-009). Een onbekend contactmoment
//   404; al geregistreerd 409; anoniem 422 (zonder cliënt geen melding; de inwoner meldt zelf, GC-035).
// - Stemde de cliënt al in met berichten via het portaal (B-007 art. 2:8), dan ontstaat de ontvangstbevestiging ook
//   als bericht, toegankelijk op het moment van registreren (art. 2:19 onder b), met een eigen willekeurig ID (KG11);
//   anders niets, en registreren vraagt niet om instemming [P] (besluit 10, Matthijs 2026-12-05; #274; R-021).
//   Hoort bij de handeling `registreren als melding`; geen eigen auditregel, zoals bij melding indienen.
// - Twee keer tegelijk (ADR-0033): de tweede botst op de sleutel van `contactmomentmelding`. `metNieuwePoging`
//   probeert dan één keer opnieuw; die poging ziet de registratie en geeft 409 met een auditregel.
// - Een lock die te lang bezet blijft (ADR-0033, aanvulling 2026-12-05): `MeldingBezet` (503) met een auditregel
//   `<handeling> bezet` in een nieuwe transactie, in de vorm van `... geweigerd`: bij vastleggen alleen met een BSN.

/** De consulent mag dit doel niet; de route weigert dan al met 403. */
export class GeenConsulent extends Error {
  constructor() {
    super('Geen consulent');
    this.name = 'GeenConsulent';
  }
}

/** Het contactmoment is al een melding geworden; één keer (GC-034). */
export class AlGeregistreerd extends Error {
  constructor() {
    super('Het contactmoment is al een melding');
    this.name = 'AlGeregistreerd';
  }
}

export interface Vastgelegd {
  /** Geen melding: geen termijn, niet in de werkvoorraad (R-019). */
  readonly soort: 'contactmoment';
  readonly id: string;
  readonly kanaal: Kanaal;
  readonly onderwerp: Contactonderwerp;
  readonly tijdstip: string;
  /** Hangt het aan een persoon? Welke, staat niet in het antwoord. */
  readonly aanPersoon: boolean;
}

export interface Geregistreerd {
  readonly contactmoment: string;
  readonly melding: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  readonly meldingsdatum: Kalenderdatum;
  readonly bevestiging: Ontvangstbevestiging;
}

type Uitkomst<T> = { readonly gelukt: T } | { readonly weigering: Error };

function uit<T>(uitkomst: Uitkomst<T>): T {
  if ('gelukt' in uitkomst) return uitkomst.gelukt;
  throw uitkomst.weigering;
}

const regelVoor =
  (medewerker: Medewerker, doel: Doel) =>
  (handeling: string, objecttype: string, objectId: string): AuditRegel => ({
    actor: medewerker.id,
    actortype: 'medewerker',
    handeling,
    objecttype,
    objectId,
    doel,
  });

export class ContactmomentVastleggen {
  constructor(
    private readonly transacties: Transacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  /**
   * De vorm van de invoer klopt niet (400 aan de grens), maar er stond een geldig BSN in (#261; ADR-0032, aanvulling
   * 2026-12-03): één auditregel `contactmoment vastleggen geweigerd`, zoals bij elke weigering met een BSN. Het BSN
   * komt niet in de regel; de regel noemt een ID dat geen contactmoment werd. Een nummer dat de elfproef niet haalt,
   * is geen BSN (R-006) en komt hier niet (besluit van Matthijs, 2026-12-03).
   */
  async weigerVormMetBsn(medewerker: Medewerker): Promise<void> {
    const doel: Doel = 'contact vastleggen';
    if (!toetsDoel(medewerker.rollen, doel).toegestaan) throw new GeenConsulent();
    const id = this.nieuwId();
    await this.transacties.binnen(medewerker.gemeente, async (opslag) => {
      await opslag.schrijfAudit(regelVoor(medewerker, doel)('contactmoment vastleggen geweigerd', 'contactmoment', id));
    });
  }

  async vastleggen(
    medewerker: Medewerker,
    invoer: Contactmomentinvoer & { readonly bsn?: Bsn | undefined },
  ): Promise<Vastgelegd> {
    const doel: Doel = 'contact vastleggen';
    if (!toetsDoel(medewerker.rollen, doel).toegestaan) throw new GeenConsulent();
    const tijdstip = this.nu();
    const regel = regelVoor(medewerker, doel);
    const id = this.nieuwId();
    // Anoniem: geen persoonsgegevens en dus geen auditregel, ook niet als het bezet is (GC-033).
    const bezet =
      invoer.bsn === undefined
        ? async () => {}
        : auditInNieuweTransactie(
            this.transacties,
            medewerker.gemeente,
            regel('contactmoment vastleggen bezet', 'contactmoment', id),
          );

    return uit(
      await metAuditBijBezet(
        () =>
          this.transacties.binnen(medewerker.gemeente, async (opslag): Promise<Uitkomst<Vastgelegd>> => {
            // Alleen met een BSN zijn er persoonsgegevens in het spel, en dus een auditregel (GC-033).
            const weiger = async (fout: string): Promise<Uitkomst<Vastgelegd>> => {
              if (invoer.bsn !== undefined)
                await opslag.schrijfAudit(regel('contactmoment vastleggen geweigerd', 'contactmoment', id));
              return { weigering: new OngeldigeInvoer(fout) };
            };
            const toets = toetsContactmoment(invoer);
            if (!toets.geldig) return weiger(toets.fout);
            let persoon: string | null = null;
            if (invoer.bsn !== undefined) {
              const bekend = await opslag.personen.metBsn(invoer.bsn);
              if (bekend.length !== 1 || bekend[0] === undefined) {
                return weiger('de gemeente kent deze persoon niet; leg het contactmoment anoniem vast');
              }
              persoon = bekend[0].id;
            }
            await opslag.voegContactmomentToe({
              id,
              kanaal: toets.kanaal,
              onderwerp: toets.onderwerp,
              tijdstip,
              persoon,
              vastgelegdDoor: medewerker.id,
            });
            if (persoon !== null) await opslag.schrijfAudit(regel('contactmoment vastleggen', 'contactmoment', id));
            return {
              gelukt: {
                soort: 'contactmoment',
                id,
                kanaal: toets.kanaal,
                onderwerp: toets.onderwerp,
                tijdstip,
                aanPersoon: persoon !== null,
              },
            };
          }),
        bezet,
      ),
    );
  }
}

export class ContactmomentRegistreren {
  constructor(
    private readonly transacties: Transacties,
    private readonly koppelen: PersoonKoppelen,
    private readonly nieuwId: () => string,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    /** Na de transactie: verdelen (R-009, ADR-0027), zoals bij melding indienen. */
    private readonly naOntvangst: (gemeente: GemeenteId, melding: string) => Promise<void> = async () => {},
  ) {}

  async registreer(medewerker: Medewerker, contactmoment: string): Promise<Geregistreerd> {
    const doel: Doel = 'melding ontvangen';
    if (!toetsDoel(medewerker.rollen, doel).toegestaan) throw new GeenConsulent();
    const tijdstip = this.nu();
    const regel = regelVoor(medewerker, doel);
    const { gemeente } = medewerker;
    const bezet = auditInNieuweTransactie(
      this.transacties,
      gemeente,
      regel('registreren als melding bezet', 'contactmoment', contactmoment),
    );

    const geregistreerd = uit(
      await metAuditBijBezet(
        () =>
          metNieuwePoging(this.transacties, gemeente, async (opslag): Promise<Uitkomst<Geregistreerd>> => {
            const weiger = async (weigering: Error): Promise<Uitkomst<Geregistreerd>> => {
              await opslag.schrijfAudit(regel('registreren als melding geweigerd', 'contactmoment', contactmoment));
              return { weigering };
            };
            const k = await opslag.contactmoment(contactmoment);
            if (k === undefined) return weiger(new MeldingNietGevonden());
            if (k.melding !== null) return weiger(new AlGeregistreerd());
            if (k.persoon === null) {
              return weiger(
                new OngeldigeInvoer('een anoniem contactmoment kan geen melding worden; de inwoner meldt zelf'),
              );
            }
            const bsn = await opslag.personen.bsnVan(k.persoon);
            if (bsn === null) return weiger(new OngeldigeInvoer('de persoon bij het contactmoment heeft geen BSN'));

            const id = this.nieuwId();
            const meldingsdatum = meldingsdatumUit(k.tijdstip);
            const zaaknummer = await opslag.voegMeldingToe({
              id,
              meldingsdatum,
              ontvangenOp: k.tijdstip,
              // Zoals een melding uit het portaal.
              team: await opslag.ontvangendTeam(),
              hulpvraag: null,
            });
            const cliënt = await this.koppelen.koppel(gemeente, opslag, id, 'cliënt', {
              soort: 'bsn',
              bsn,
              herkomst: 'invoer',
            });
            await opslag.registreerAlsMelding(k.id, id, medewerker.id, tijdstip);
            const bevestiging = bevestigOntvangst(meldingsdatum);
            if (await opslag.heeftInstemming(cliënt.persoon)) {
              await opslag.voegBerichtToe({
                id: `B-${this.nieuwId()}`,
                persoon: cliënt.persoon,
                melding: id,
                soort: 'ontvangstbevestiging',
                inhoud: bevestiging,
                toegankelijkOp: tijdstip,
              });
            }
            await opslag.schrijfAudit(regel('registreren als melding', 'melding', id));
            return { gelukt: { contactmoment: k.id, melding: id, zaaknummer, meldingsdatum, bevestiging } };
          }),
        bezet,
      ),
    );
    await this.naOntvangst(gemeente, geregistreerd.melding);
    return geregistreerd;
  }
}
