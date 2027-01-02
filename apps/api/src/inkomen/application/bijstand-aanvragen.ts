import type { Doel } from '../../autorisatie/domain/doel.js';
import { metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Brp } from '../../personen/application/brp.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { koppelOpBsn } from '../../personen/application/koppel-op-bsn.js';
import { isBsn, parseBsn } from '../../personen/domain/koppelen.js';
import {
  type Antwoorden,
  antwoordenUit,
  type Antwoordfout,
  antwoordfout,
  feitenUitHetFormulier,
  inkomensmaand,
  partnerfout,
  type Partnerfout,
  type Partnerkeuze,
  zijnDezelfdeAntwoorden,
} from '../domain/aanvraagformulier.js';
import type { Centen } from '../domain/centen.js';
import { bevestigOntvangst, type Ontvangstbevestiging } from '../domain/ontvangstbevestiging.js';
import { vermogensgrensOp } from '../domain/papieren-aanvraag.js';
import { leesRekeningnummer, type Rekeningnummer } from '../domain/rekeningnummer.js';
import type { Huishouden } from '../domain/parameters.js';
import { buitenDeRoute } from '../domain/route.js';
import { auditregelVanAanvrager, eisAanvrager, persoonVan } from './aanvrager.js';
import {
  type Inkomensaanvraag,
  type Inkomensopslag,
  type Inkomenstransacties,
  metNieuwePogingBijBotsing,
  type NieuwePartner,
} from './inkomensopslag.js';
import { beletVan, geboortedatumVan, heeftAnderePeriode, isZelfdePartner, koppelPartner } from './partner.js';

// R-060 Bijzondere bijstand aanvragen (docs/context/inkomen/regels.md; ADR-0047, ADR-0050). De inwoner vraagt voor zichzelf aan, met het BSN van
// de inlog. In één transactie ontstaan de aanvraag bij het team van Inkomen, de feiten met hun twee data en het rekeningnummer.
// - Wie niet in de route past, wordt niet geweigerd: de aanvraag komt binnen, met de reden voor de medewerker (R-062).
// - Met een partner (R-098; ADR-0056) geeft de inwoner het BSN en de geboortedatum van die partner op. Klopt dat niet samen met de BRP, dan volgt één algemene weigering:
//   niemand hoort zo iets over een ander. Gaat de zaak tussen partners of wil de inwoner eerst een gesprek, dan legt het systeem over de partner niets vast.
// - Een aanvraag zonder het besluit van de Raad komt ook binnen (V-I25).
// - Kwam er al een aanvraag binnen met dezelfde sleutel (RG13, ADR-0046), dan komt er geen tweede.
// - Stemde de inwoner in met het portaal, dan staat de ontvangstbevestiging daar ook als bericht klaar (ADR-0031).
// - Een bedrag of rekeningnummer staat nooit in een foutmelding of in de audit (R-072).

const DOEL: Doel = 'bijstand aanvragen';
const HANDELING = 'aanvragen';
const PARTNER_OPZOEKEN = 'partner opzoeken';

/** Wat de inwoner over de partner opgaf. */
export type Partneropgave = Partnerkeuze<{ readonly bsn: string; readonly geboortedatum: Kalenderdatum }>;

export interface Aanvraaginvoer extends Antwoorden {
  /** Alleen bij de leefvorm `met partner`. Zonder partner behandelt een medewerker zo'n aanvraag. */
  readonly partner?: Partneropgave | undefined;
  /** Zoals de inwoner het intypte. */
  readonly rekeningnummer: string;
  readonly instemmingPortaal: boolean;
  /** De sleutel waarmee het portaal hetzelfde verzoek nog een keer kan sturen (ADR-0046). */
  readonly inzending?: string | undefined;
}

export interface BijstandAangevraagd {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly ontvangstbevestiging: Ontvangstbevestiging;
}

/** Wat het scherm nodig heeft om het formulier te tonen. */
export interface Formuliergegevens {
  /** De eerste dag van de maand waarover het inkomen gevraagd wordt. */
  readonly inkomensmaand: Kalenderdatum;
  readonly vermogensgrens: Centen;
  /** De grens voor de inwoner en de partner samen; null als ze niet bekend is, en dan kan de partner niet bij de aanvraag. */
  readonly vermogensgrensMetPartner: Centen | null;
}

export type RedenNietAangevraagd =
  'gemeente niet ingesteld' | 'geen geldig rekeningnummer' | 'partner niet gevonden' | Antwoordfout | Partnerfout;

const UITLEG: Readonly<Record<RedenNietAangevraagd, string>> = {
  'gemeente niet ingesteld': 'In deze gemeente kunt u hier nu geen bijzondere bijstand aanvragen',
  'geen geldig rekeningnummer': 'Het rekeningnummer klopt niet',
  'andere maand': 'De vraag over uw inkomen gaat nu over een andere maand',
  'grens gewijzigd': 'Het bedrag bij de vraag over uw vermogen is veranderd',
  'vermogen niet boven de grens': 'Uw vermogen ligt niet boven het bedrag in de vraag',
  'partner past niet bij de leefvorm': 'U kunt alleen een partner opgeven als u met een partner woont',
  'partner is de aanvrager': 'U gaf uw eigen burgerservicenummer op bij uw partner',
  'partner niet gevonden': 'Het burgerservicenummer en de geboortedatum van uw partner horen niet bij elkaar',
};

/** De aanvraag kan zo niet. De tekst noemt nooit wat de inwoner invulde. */
export class BijstandsaanvraagGeweigerd extends Error {
  constructor(readonly reden: RedenNietAangevraagd) {
    super(UITLEG[reden]);
    this.name = 'BijstandsaanvraagGeweigerd';
  }
}

type Uitkomst =
  | { readonly aangevraagd: BijstandAangevraagd }
  /** Met `aanvraag` als de inwoner die zelf deed; dan is zij het object van de auditregel. */
  | { readonly weigering: Error; readonly aanvraag?: string };

/** Het team en de vermogensgrens van deze dag; undefined als de gemeente het domein niet gebruikt of er geen grens bekend is. */
async function instelling(opslag: Inkomensopslag, dag: Kalenderdatum, huishouden: Huishouden) {
  const team = await opslag.inkomensteam();
  const grens = vermogensgrensOp(await opslag.parameters(), dag, huishouden);
  return team === undefined || grens === null ? undefined : { team, grens };
}

export class BijstandAanvragen {
  constructor(
    private readonly transacties: Inkomenstransacties,
    private readonly brp: Brp,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  /** Gegevens van de gemeente en niet van een persoon, dus zonder auditregel. Null als aanvragen hier niet kan. */
  async formulier(inwoner: Inwoner): Promise<Formuliergegevens | null> {
    eisAanvrager(inwoner, DOEL);
    const dag = dagInNederland(this.nu());
    return this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const gevonden = await instelling(opslag, dag, 'alleenstaande');
      if (gevonden === undefined) return null;
      const samen = await instelling(opslag, dag, 'gehuwden');
      return {
        inkomensmaand: inkomensmaand(dag),
        vermogensgrens: gevonden.grens,
        vermogensgrensMetPartner: samen?.grens ?? null,
      };
    });
  }

  async vraagAan(inwoner: Inwoner, invoer: Aanvraaginvoer): Promise<BijstandAangevraagd> {
    eisAanvrager(inwoner, DOEL);
    const tijdstip = this.nu();
    const rekeningnummer = leesRekeningnummer(invoer.rekeningnummer);
    if (rekeningnummer === null) {
      return this.#weiger(inwoner, new BijstandsaanvraagGeweigerd('geen geldig rekeningnummer'));
    }
    const uitkomst = await metAuditBijBezet(
      () =>
        metNieuwePogingBijBotsing(this.transacties, inwoner.gemeente, (opslag) =>
          this.#vraagAan(opslag, inwoner, { ...invoer, rekeningnummer }, tijdstip),
        ),
      () => this.#legNietGeluktVast(inwoner, `${HANDELING} bezet`),
    );
    if ('weigering' in uitkomst) return this.#weiger(inwoner, uitkomst.weigering, uitkomst.aanvraag);
    return uitkomst.aangevraagd;
  }

  async #vraagAan(
    opslag: Inkomensopslag,
    inwoner: Inwoner,
    invoer: Aanvraaginvoer & { readonly rekeningnummer: Rekeningnummer },
    tijdstip: string,
  ): Promise<Uitkomst> {
    const eerder = invoer.inzending === undefined ? undefined : await opslag.aanvraagBijInzending(invoer.inzending);
    if (eerder !== undefined) return this.#herhaald(opslag, inwoner, invoer, eerder);

    const datumVanOntvangst = dagInNederland(tijdstip);
    const { partner } = invoer;
    const metPartner = partner?.soort === 'gegevens';
    const gemeente = await instelling(opslag, datumVanOntvangst, metPartner ? 'gehuwden' : 'alleenstaande');
    if (gemeente === undefined) return { weigering: new BijstandsaanvraagGeweigerd('gemeente niet ingesteld') };
    const fout =
      partnerfout(invoer.leefvorm, partner, inwoner.bsn) ?? antwoordfout(invoer, datumVanOntvangst, gemeente.grens);
    if (fout !== null) return { weigering: new BijstandsaanvraagGeweigerd(fout) };
    if (metPartner && !(await this.#kentPartner(opslag, inwoner, partner))) {
      return { weigering: new BijstandsaanvraagGeweigerd('partner niet gevonden') };
    }

    const aanvrager = await this.#koppel(opslag, inwoner.gemeente, inwoner);
    const ander = metPartner ? await this.#koppelPartner(opslag, inwoner, partner.bsn) : null;
    const buiten = buitenDeRoute(
      {
        leefvorm: invoer.leefvorm,
        geboortedatum: await geboortedatumVan(opslag, aanvrager.persoon),
        partner: ander ? { geboortedatum: await geboortedatumVan(opslag, ander.persoon) } : beletVan(partner),
        andereDraagkrachtperiode: await heeftAnderePeriode(
          opslag,
          ander ? [aanvrager.persoon, ander.persoon] : [aanvrager.persoon],
          datumVanOntvangst,
        ),
      },
      datumVanOntvangst,
    );
    const id = `IA-${this.nieuwId()}`;
    const zaaknummer = await opslag.voegAanvraagToe({
      id,
      team: gemeente.team,
      ontvangenOp: tijdstip,
      datumVanOntvangst,
      persoon: aanvrager.persoon,
      grond: aanvrager.grond,
      koppelherkomst: aanvrager.koppelherkomst,
      partner: ander,
      buitenDeRoute: buiten,
      instemmingPortaalOp: invoer.instemmingPortaal ? tijdstip : null,
      weg: 'portaal',
      kantoor: null,
      ingevoerdDoor: null,
      inzending: invoer.inzending,
    });
    const ontvangstbevestiging = bevestigOntvangst({ datumVanOntvangst, buitenDeRoute: buiten });
    // B-007 art. 2:8: alleen wie instemde, krijgt berichten in het portaal.
    if (invoer.instemmingPortaal) {
      await opslag.voegBerichtToe({
        id: this.nieuwId(),
        aanvraag: id,
        soort: 'ontvangstbevestiging',
        inhoud: ontvangstbevestiging,
        toegankelijkOp: tijdstip,
      });
    }
    const vastlegging = { aanvraag: id, herkomst: 'inwoner', door: aanvrager.persoon, op: tijdstip } as const;
    await opslag.voegFeitenToe(vastlegging, feitenUitHetFormulier(invoer, datumVanOntvangst));
    await opslag.voegRekeningnummerToe(vastlegging, 1, invoer.rekeningnummer);
    await opslag.schrijfAudit(
      auditregelVanAanvrager(inwoner, aanvrager.persoon, { handeling: HANDELING, doel: DOEL, aanvraag: id }),
    );
    return { aangevraagd: { id, zaaknummer, ontvangstbevestiging } };
  }

  #koppel(opslag: Inkomensopslag, gemeente: GemeenteId, inwoner: Inwoner) {
    return koppelOpBsn({ brp: this.brp, nieuwId: this.nieuwId }, gemeente, opslag, {
      bsn: inwoner.bsn,
      herkomst: 'digid',
    });
  }

  /**
   * Horen het BSN en de geboortedatum van de partner bij elkaar? Ook een bekende persoon gaat langs de BRP: wat de gemeente al weet, maakt geen verschil in het
   * antwoord. Een auditregel bij elke vraag.
   */
  async #kentPartner(
    opslag: Inkomensopslag,
    inwoner: Inwoner,
    { bsn, geboortedatum }: { readonly bsn: string; readonly geboortedatum: Kalenderdatum },
  ): Promise<boolean> {
    const geldig = isBsn(bsn) ? parseBsn(bsn) : undefined;
    const gevonden = geldig && (await this.brp.bevraag(inwoner.gemeente, geldig));
    const klopt = gevonden !== undefined && gevonden.geboortedatum === geboortedatum;
    if (!klopt) {
      const bekend = geldig && (await opslag.personen.metBsn(geldig))[0]?.id;
      const opgezocht = bekend ?? this.nieuwId();
      await this.#schrijfOpzoeking(opslag, inwoner, `${PARTNER_OPZOEKEN} geweigerd`, opgezocht);
    }
    return klopt;
  }

  async #koppelPartner(opslag: Inkomensopslag, inwoner: Inwoner, bsn: string): Promise<NieuwePartner> {
    const bronnen = { brp: this.brp, nieuwId: this.nieuwId };
    const { persoon, grond, koppelherkomst } = await koppelPartner(bronnen, inwoner.gemeente, opslag, parseBsn(bsn));
    await this.#schrijfOpzoeking(opslag, inwoner, PARTNER_OPZOEKEN, persoon);
    return { persoon, grond, koppelherkomst };
  }

  async #schrijfOpzoeking(opslag: Inkomensopslag, inwoner: Inwoner, handeling: string, opgezocht: string) {
    const persoon = await persoonVan(opslag, inwoner);
    await opslag.schrijfAudit(auditregelVanAanvrager(inwoner, persoon, { handeling, doel: DOEL, opgezocht }));
  }

  /** Dezelfde inwoner met dezelfde antwoorden krijgt het antwoord van de eerste keer. Elk ander verzoek met die sleutel wordt geweigerd. */
  async #herhaald(
    opslag: Inkomensopslag,
    inwoner: Inwoner,
    invoer: Aanvraaginvoer & { readonly rekeningnummer: Rekeningnummer },
    eerder: Inkomensaanvraag,
  ): Promise<Uitkomst> {
    const weigering = new InzendingAlOntvangen();
    const persoon = await persoonVan(opslag, inwoner);
    // De audit koppelt de aanvraag van een ander niet aan deze inwoner.
    if (persoon !== eerder.persoon) return { weigering };
    const zelfde =
      eerder.weg === 'portaal' &&
      zijnDezelfdeAntwoorden(antwoordenUit(await opslag.feiten(eerder.id)), invoer) &&
      (await opslag.rekeningnummers(eerder.id))[0] === invoer.rekeningnummer &&
      (await isZelfdePartner(opslag, eerder, invoer.partner)) &&
      // Later alsnog instemmen heeft een eigen tijdstip en telt hier niet.
      (eerder.instemmingPortaalOp === eerder.ontvangenOp) === invoer.instemmingPortaal;
    if (!zelfde) return { weigering, aanvraag: eerder.id };
    await opslag.schrijfAudit(
      auditregelVanAanvrager(inwoner, persoon, {
        handeling: `${HANDELING} herhaald`,
        doel: DOEL,
        aanvraag: eerder.id,
      }),
    );
    const { id, zaaknummer } = eerder;
    return { aangevraagd: { id, zaaknummer, ontvangstbevestiging: bevestigOntvangst(eerder) } };
  }

  async #weiger(inwoner: Inwoner, weigering: Error, aanvraag?: string): Promise<never> {
    await this.#legNietGeluktVast(inwoner, `${HANDELING} geweigerd`, aanvraag);
    throw weigering;
  }

  /** In een eigen transactie: één auditregel. */
  async #legNietGeluktVast(inwoner: Inwoner, handeling: string, aanvraag?: string): Promise<void> {
    await this.transacties.binnen(inwoner.gemeente, async (opslag) => {
      const persoon = await persoonVan(opslag, inwoner);
      await opslag.schrijfAudit(auditregelVanAanvrager(inwoner, persoon, { handeling, doel: DOEL, aanvraag }));
    });
  }
}
