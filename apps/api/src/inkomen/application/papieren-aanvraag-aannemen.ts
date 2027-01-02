import { createHash } from 'node:crypto';
import type { AuditRegel } from '../../audit/audittrail.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import type { Inhoudsopslag } from '../../documentinhoud/application/inhoudsopslag.js';
import { type Mediatype, toetsInhoud } from '../../documentinhoud/domain/inhoud.js';
import { InzendingAlOntvangen } from '../../inzending/inzending.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Brp, BrpPersoon } from '../../personen/application/brp.js';
import { BsnNietBevestigd, koppelOpBsn } from '../../personen/application/koppel-op-bsn.js';
import { type Bsn, isBsn, parseBsn } from '../../personen/domain/koppelen.js';
import { inkomensmaand, partnerfout, type Partnerkeuze } from '../domain/aanvraagformulier.js';
import { AANVRAAG_OP_PAPIER } from '../domain/document.js';
import { INKOMEN_TEAMROLLEN } from '../domain/inkomensteam.js';
import {
  type Briefgegevens,
  feitenUitDeBrief,
  gegevensUitDeBrief,
  type Kantoor,
  papierfout,
  type Papierweg,
  vermogensgrensOp,
  zijnDezelfdeGegevens,
} from '../domain/papieren-aanvraag.js';
import { leesRekeningnummer, type Rekeningnummer } from '../domain/rekeningnummer.js';
import { buitenDeRoute } from '../domain/route.js';
import type { Formuliergegevens } from './bijstand-aanvragen.js';
import { OPZOEKING } from './aanvrager.js';
import { InkomensinvoerGeweigerd, type Invoerreden } from './inkomensfouten.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import {
  type Inkomensaanvraag,
  type Inkomensopslag,
  type Inkomenstransacties,
  metNieuwePogingBijBotsing,
  type NieuwePartner,
} from './inkomensopslag.js';
import { beletVan, geboortedatumVan, heeftAnderePeriode, isZelfdePartner, koppelPartner } from './partner.js';

// R-097 Een aanvraag bijzondere bijstand op papier aannemen (docs/context/inkomen/regels.md; akkoord van Matthijs op 2027-01-02).
// - Een inkomensconsulent of inkomensteamleider die in een team van Inkomen zit. Een rol zonder team is niet genoeg (403, met een auditregel).
// - Eerst het BSN opzoeken: de medewerker vergelijkt de naam, het adres en de geboortedatum uit de BRP met de brief. Er ontstaat dan nog niets.
// - Dan in één transactie de aanvraag, de scan, en wat de brief zegt. Herkomst `op papier`, met de medewerker die het overnam (R-068: die stelt niet vast).
// - De inwoner stemde niet in met berichten via het portaal (B-007 art. 2:8); dat kan later alsnog in het portaal.
// - Staat er een partner in de brief, dan hoort die bij de aanvraag (R-098). Tekende die mee, dan is er toestemming; anders vraagt de consulent erom.
// - Het BSN, een bedrag, het rekeningnummer en het kantoor staan nooit in een foutmelding of in de audit (R-072).

const HANDELING = 'aannemen';
const DOCUMENT = 'inkomensdocument';

/** Het doel volgt uit de rol: zo noemt "Wie zag mijn gegevens" de juiste rol (ADR-0036). */
const DOELEN = [
  [INKOMEN_TEAMROLLEN.behandelt, 'bijstandsaanvraag aannemen'],
  [INKOMEN_TEAMROLLEN.leidt, 'bijstandsaanvraag aannemen als teamleider'],
] as const satisfies readonly (readonly [string, Doel])[];

/** Wie er bij dit BSN hoort, om met de brief te vergelijken. Elk veld erbij is een beslissing over privacy. */
export interface GevondenAanvrager {
  readonly naam: string;
  readonly geboortedatum: Kalenderdatum;
  readonly adres: string;
}

export const GEVONDEN_AANVRAGER_VELDEN = [
  'naam',
  'geboortedatum',
  'adres',
] as const satisfies readonly (keyof GevondenAanvrager)[];

export interface Papierinvoer extends Omit<Briefgegevens, 'partnerStemtIn'> {
  readonly bsn: string;
  /** Alleen bij de leefvorm `met partner`. `toestemming` is waar als de partner meetekende. */
  readonly partner?: Partnerkeuze<{ readonly bsn: string; readonly toestemming: boolean }> | null | undefined;
  readonly weg: Papierweg;
  /** De dag waarop de gemeente de brief ontving. */
  readonly ontvangenOp: Kalenderdatum;
  /** Zoals het in de brief staat; null als het er niet in staat. */
  readonly rekeningnummer: string | null;
  readonly kantoor: Kantoor | null;
  /** De scan van de brief of het formulier. */
  readonly scan: Uint8Array;
  /** De sleutel waarmee de werkplek hetzelfde verzoek nog een keer kan sturen (ADR-0046). */
  readonly inzending: string;
}

export interface PapierenAanvraagAangenomen {
  readonly id: string;
  readonly zaaknummer: string;
}

interface Getoetst extends Omit<Papierinvoer, 'bsn' | 'rekeningnummer' | 'partner'>, Briefgegevens {
  readonly bsn: Bsn;
  readonly partner: Partnerkeuze<{ readonly bsn: Bsn }> | undefined;
  readonly rekeningnummer: Rekeningnummer | null;
  readonly mediatype: Mediatype;
}

type Uitkomst<T> =
  | { readonly gelukt: T }
  /** Met `aanvraag` als de weigering over een aanvraag gaat die er al is. */
  | { readonly weigering: Error; readonly aanvraag?: string };

export class PapierenAanvraagAannemen {
  constructor(
    private readonly transacties: Inkomenstransacties,
    private readonly inhoudsopslag: Pick<Inhoudsopslag, 'bewaar'>,
    private readonly brp: Brp,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
    private readonly nieuwId: () => string,
  ) {}

  /** De maand van het inkomen en de vermogensgrens bij een dag van ontvangst. Gegevens van de gemeente, dus zonder auditregel. */
  async formulier(medewerker: Inkomensmedewerker, ontvangenOp: Kalenderdatum): Promise<Formuliergegevens> {
    eisDoelen(medewerker);
    if (ontvangenOp > this.#vandaag()) throw new InkomensinvoerGeweigerd('datum in de toekomst');
    const parameters = await this.transacties.binnen(medewerker.gemeente, (opslag) => opslag.parameters());
    const grens = vermogensgrensOp(parameters, ontvangenOp, 'alleenstaande');
    if (grens === null) throw new InkomensinvoerGeweigerd('geen vermogensgrens bekend');
    return {
      inkomensmaand: inkomensmaand(ontvangenOp),
      vermogensgrens: grens,
      vermogensgrensMetPartner: vermogensgrensOp(parameters, ontvangenOp, 'gehuwden'),
    };
  }

  /** Wie er bij het BSN hoort. Elke keer een auditregel, ook als er niemand is; er ontstaat geen persoon en geen aanvraag. */
  async zoekOp(medewerker: Inkomensmedewerker, invoer: string): Promise<GevondenAanvrager> {
    const [eerste] = eisDoelen(medewerker);
    const uitkomst = await this.transacties.binnen(
      medewerker.gemeente,
      async (opslag): Promise<Uitkomst<GevondenAanvrager>> => {
        const bsn = isBsn(invoer) ? parseBsn(invoer) : undefined;
        const doel = await doelInHetTeam(opslag, medewerker);
        const mag = doel !== undefined;
        // Het ID van de persoon als de gemeente die kent, anders een los nummer: nooit het BSN.
        const object = (mag && bsn && (await opslag.personen.metBsn(bsn))[0]?.id) || this.nieuwId();
        const gevonden = mag && bsn ? await this.brp.bevraag(medewerker.gemeente, bsn) : undefined;
        await opslag.schrijfAudit(
          auditregelVanMedewerker(
            medewerker,
            gevonden ? 'raadplegen' : 'raadplegen geweigerd',
            object,
            doel ?? eerste,
            OPZOEKING,
          ),
        );
        if (!mag) return { weigering: new GeenInkomensrol() };
        if (gevonden) return { gelukt: toonAanvrager(gevonden) };
        return { weigering: new InkomensinvoerGeweigerd(bsn ? 'bsn onbekend' : 'bsn klopt niet') };
      },
    );
    if ('weigering' in uitkomst) throw uitkomst.weigering;
    return uitkomst.gelukt;
  }

  async neemAan(medewerker: Inkomensmedewerker, invoer: Papierinvoer): Promise<PapierenAanvraagAangenomen> {
    // 1. Mag het, en klopt de invoer? Dan pas gaat de scan naar de objectopslag, buiten de transactie (ADR-0030).
    const getoetst = await this.#in(medewerker, (opslag, doel) => this.#toets(opslag, medewerker, doel, invoer));
    if ('eerder' in getoetst) return getoetst.eerder;
    const bewaard = await this.inhoudsopslag.bewaar(medewerker.gemeente, invoer.scan, getoetst.nieuw.mediatype);
    // 2. Vastleggen. Een gelijktijdig verzoek met dezelfde sleutel kan net eerder zijn geweest.
    return this.#in(medewerker, async (opslag, doel) => {
      const opnieuw = await this.#toets(opslag, medewerker, doel, invoer);
      if ('weigering' in opnieuw) return opnieuw;
      if ('eerder' in opnieuw.gelukt) return { gelukt: opnieuw.gelukt.eerder };
      return { gelukt: await this.#legVast(opslag, medewerker, doel, opnieuw.gelukt.nieuw, bewaard) };
    });
  }

  async #toets(
    opslag: Inkomensopslag,
    medewerker: Inkomensmedewerker,
    doel: Doel,
    invoer: Papierinvoer,
  ): Promise<Uitkomst<{ readonly nieuw: Getoetst } | { readonly eerder: PapierenAanvraagAangenomen }>> {
    const geweigerd = (reden: Invoerreden) => ({ weigering: new InkomensinvoerGeweigerd(reden) });
    if (!isBsn(invoer.bsn)) return geweigerd('bsn klopt niet');
    const inhoud = toetsInhoud(invoer.scan);
    if (!inhoud.geldig) return geweigerd(inhoud.fout);
    const rekeningnummer = invoer.rekeningnummer === null ? null : leesRekeningnummer(invoer.rekeningnummer);
    if (invoer.rekeningnummer !== null && rekeningnummer === null) return geweigerd('rekeningnummer klopt niet');
    const gegeven = invoer.partner?.soort === 'gegevens' ? invoer.partner : undefined;
    if (gegeven !== undefined && !isBsn(gegeven.bsn)) return geweigerd('bsn partner klopt niet');
    const huishouden = gegeven === undefined ? 'alleenstaande' : 'gehuwden';
    const grens = vermogensgrensOp(await opslag.parameters(), invoer.ontvangenOp, huishouden);
    const fout =
      partnerfout(invoer.leefvorm, invoer.partner ?? undefined, invoer.bsn) ??
      papierfout(invoer, this.#vandaag(), grens);
    if (fout !== null) return geweigerd(fout);
    const nieuw: Getoetst = {
      ...invoer,
      partner: gegeven ? { soort: 'gegevens', bsn: parseBsn(gegeven.bsn) } : belet(invoer.partner),
      partnerStemtIn: gegeven?.toestemming === true,
      bsn: parseBsn(invoer.bsn),
      rekeningnummer,
      mediatype: inhoud.mediatype,
      kantoor: invoer.kantoor && { ...invoer.kantoor, naam: invoer.kantoor.naam.trim() },
    };
    const eerder = await opslag.aanvraagBijInzending(invoer.inzending);
    if (eerder === undefined) return { gelukt: { nieuw } };
    // Met dezelfde sleutel is er al een aanvraag: dezelfde geeft het antwoord van de eerste keer, een andere wordt geweigerd.
    const persoon = (await opslag.personen.metBsn(nieuw.bsn))[0]?.id;
    if (persoon !== eerder.persoon || eerder.weg === 'portaal') return { weigering: new InzendingAlOntvangen() };
    if (!(await isDezelfde(opslag, eerder, nieuw))) {
      return { weigering: new InzendingAlOntvangen(), aanvraag: eerder.id };
    }
    await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, `${HANDELING} herhaald`, eerder.id, doel));
    return { gelukt: { eerder: { id: eerder.id, zaaknummer: eerder.zaaknummer } } };
  }

  async #legVast(
    opslag: Inkomensopslag,
    medewerker: Inkomensmedewerker,
    doel: Doel,
    brief: Getoetst,
    bewaard: Awaited<ReturnType<Inhoudsopslag['bewaar']>>,
  ): Promise<PapierenAanvraagAangenomen> {
    const team = await opslag.inkomensteam();
    // Wie dit doet, zit in een team van Inkomen; zonder team voor nieuwe zaken is de inrichting niet af (R-023).
    if (team === undefined) throw new InkomensinvoerGeweigerd('gemeente niet ingesteld');
    const tijdstip = this.nu();
    const aanvrager = await koppelOpBsn({ brp: this.brp, nieuwId: this.nieuwId }, medewerker.gemeente, opslag, {
      bsn: brief.bsn,
      herkomst: 'invoer',
    });
    const partner =
      brief.partner?.soort === 'gegevens'
        ? await this.#koppelPartner(opslag, medewerker, doel, brief.partner.bsn)
        : null;
    const id = `IA-${this.nieuwId()}`;
    const zaaknummer = await opslag.voegAanvraagToe({
      id,
      team,
      ontvangenOp: tijdstip,
      datumVanOntvangst: brief.ontvangenOp,
      persoon: aanvrager.persoon,
      grond: aanvrager.grond,
      koppelherkomst: aanvrager.koppelherkomst,
      partner,
      buitenDeRoute: buitenDeRoute(
        {
          leefvorm: brief.leefvorm,
          geboortedatum: await geboortedatumVan(opslag, aanvrager.persoon),
          partner: partner
            ? { geboortedatum: await geboortedatumVan(opslag, partner.persoon) }
            : beletVan(brief.partner),
          andereDraagkrachtperiode: await heeftAnderePeriode(
            opslag,
            partner ? [aanvrager.persoon, partner.persoon] : [aanvrager.persoon],
            brief.ontvangenOp,
          ),
          kantoorWilBetaling: brief.kantoor?.wilBetaling,
        },
        brief.ontvangenOp,
      ),
      instemmingPortaalOp: null,
      weg: brief.weg,
      kantoor: brief.kantoor,
      ingevoerdDoor: medewerker.id,
      inzending: brief.inzending,
    });
    await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, HANDELING, id, doel));

    const vastlegging = { aanvraag: id, herkomst: 'op papier', door: medewerker.id, op: tijdstip } as const;
    const feiten = feitenUitDeBrief(brief, brief.ontvangenOp);
    if (feiten.length > 0) await opslag.voegFeitenToe(vastlegging, feiten);
    if (brief.rekeningnummer !== null) await opslag.voegRekeningnummerToe(vastlegging, 1, brief.rekeningnummer);

    const document = `ID-${this.nieuwId()}`;
    await opslag.vergrendelAanvraag(id);
    await opslag.voegDocumentToe({
      id: document,
      aanvraag: id,
      soort: AANVRAAG_OP_PAPIER,
      mediatype: brief.mediatype,
      grootte: bewaard.grootte,
      sha256: bewaard.sha256,
      objectsleutel: bewaard.sleutel,
      objectversie: bewaard.versie,
      door: medewerker.id,
      herkomst: 'medewerker',
      toegevoegdOp: tijdstip,
    });
    await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'toevoegen', document, doel, DOCUMENT));
    return { id, zaaknummer };
  }

  async #koppelPartner(
    opslag: Inkomensopslag,
    medewerker: Inkomensmedewerker,
    doel: Doel,
    bsn: Bsn,
  ): Promise<NieuwePartner> {
    const gekoppeld = await koppelPartner(
      { brp: this.brp, nieuwId: this.nieuwId },
      medewerker.gemeente,
      opslag,
      bsn,
    ).catch((fout: unknown) => {
      throw fout instanceof BsnNietBevestigd ? new InkomensinvoerGeweigerd('bsn partner onbekend') : fout;
    });
    const { persoon, grond, koppelherkomst } = gekoppeld;
    await opslag.schrijfAudit(auditregelVanMedewerker(medewerker, 'partner opzoeken', persoon, doel, OPZOEKING));
    return { persoon, grond, koppelherkomst };
  }

  /** Eén transactie; elke weigering krijgt één auditregel, ook als de database bezet is. */
  async #in<T>(
    medewerker: Inkomensmedewerker,
    werk: (opslag: Inkomensopslag, doel: Doel) => Promise<Uitkomst<T>>,
  ): Promise<T> {
    const [eerste] = eisDoelen(medewerker);
    let doel: Doel = eerste;
    const regel = (handeling: string, aanvraag?: string): AuditRegel =>
      aanvraag === undefined
        ? auditregelVanMedewerker(medewerker, handeling, this.nieuwId(), doel, OPZOEKING)
        : auditregelVanMedewerker(medewerker, handeling, aanvraag, doel);
    const uitkomst = await metAuditBijBezet(
      async (): Promise<Uitkomst<T>> => {
        try {
          return await metNieuwePogingBijBotsing(this.transacties, medewerker.gemeente, async (opslag) => {
            const gevonden = await doelInHetTeam(opslag, medewerker);
            if (gevonden === undefined) return { weigering: new GeenInkomensrol() };
            doel = gevonden;
            return werk(opslag, gevonden);
          });
        } catch (fout) {
          // Deze twee draaien de hele transactie terug; de auditregel komt daarom hieronder, in een eigen transactie.
          if (fout instanceof BsnNietBevestigd) return { weigering: new InkomensinvoerGeweigerd('bsn onbekend') };
          if (fout instanceof InkomensinvoerGeweigerd) return { weigering: fout };
          throw fout;
        }
      },
      () => auditInNieuweTransactie(this.transacties, medewerker.gemeente, regel(`${HANDELING} bezet`))(),
    );
    if ('gelukt' in uitkomst) return uitkomst.gelukt;
    await this.transacties.binnen(medewerker.gemeente, (opslag) =>
      opslag.schrijfAudit(regel(`${HANDELING} geweigerd`, uitkomst.aanvraag)),
    );
    throw uitkomst.weigering;
  }

  #vandaag(): Kalenderdatum {
    return dagInNederland(this.nu());
  }
}

/** De doelen die bij de rollen in het token horen, of 403. De controller eist zo'n rol ook al. */
function eisDoelen(medewerker: Inkomensmedewerker): readonly [Doel, ...Doel[]] {
  const [eerste, ...rest] = DOELEN.filter(([rol, doel]) => heeftDoel(medewerker, rol, doel)).map(([, doel]) => doel);
  if (eerste === undefined) throw new GeenInkomensrol();
  return [eerste, ...rest];
}

/** Het doel waarmee deze medewerker in een team van Inkomen zit: de rol in het token én in dat team. */
async function doelInHetTeam(opslag: Inkomensopslag, medewerker: Inkomensmedewerker): Promise<Doel | undefined> {
  const inHetTeam = await opslag.rollenBijInkomen(medewerker.id);
  return DOELEN.find(([rol, doel]) => inHetTeam.includes(rol) && heeftDoel(medewerker, rol, doel))?.[1];
}

const belet = (partner: Papierinvoer['partner']): Getoetst['partner'] => {
  const soort = beletVan(partner ?? undefined);
  return soort && { soort };
};

const toonAanvrager = (p: BrpPersoon): GevondenAanvrager => ({
  naam: `${p.voornamen} ${p.achternaam}`,
  geboortedatum: kalenderdatum(p.geboortedatum),
  adres: `${p.straat} ${p.huisnummer}, ${p.postcode} ${p.woonplaats}`,
});

/** Zegt deze brief hetzelfde als de aanvraag die er al is, met dezelfde scan? Wat een medewerker later vastlegde, telt niet mee. */
async function isDezelfde(opslag: Inkomensopslag, eerder: Inkomensaanvraag, brief: Getoetst): Promise<boolean> {
  const feiten = (await opslag.feiten(eerder.id)).filter((f) => f.herkomst === 'op papier');
  const [rekeningnummer = null] = await opslag.rekeningnummers(eerder.id);
  const scan = (await opslag.documenten(eerder.id)).find((d) => d.soort === AANVRAAG_OP_PAPIER);
  return (
    eerder.weg === brief.weg &&
    eerder.datumVanOntvangst === brief.ontvangenOp &&
    eerder.kantoor?.naam === brief.kantoor?.naam &&
    eerder.kantoor?.wilBetaling === brief.kantoor?.wilBetaling &&
    rekeningnummer === brief.rekeningnummer &&
    (await isZelfdePartner(opslag, eerder, brief.partner)) &&
    zijnDezelfdeGegevens(gegevensUitDeBrief(feiten), brief) &&
    scan?.sha256 === createHash('sha256').update(brief.scan).digest('hex')
  );
}
