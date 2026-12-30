import type { Doel } from '../../autorisatie/domain/doel.js';
import {
  GEEN_TERMIJN,
  type GeplaatsteZaak,
  overzichtVan,
  type Stappenoverzicht as Overzicht,
  type Staptermijn,
  type ZakenInStap as Zaken,
  zakenIn,
} from '../../doorlooptijd/application/stappen.js';
import { laatsteDag } from '../../doorlooptijd/domain/stap.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import { type Aanvulling, type Beslissing, beslissingOver, standVanDeAanvulling } from '../domain/aanvulling.js';
import { INKOMENSSTAPPEN, type Inkomensstap, ligtIn, type NaBesluit, WACHT_OP_PER_STAP } from '../domain/stap.js';
import { termijnNu, type Termijnstatus } from '../domain/termijnstatus.js';
import { isStuktaak, type Vervolgtaak } from '../domain/vervolg.js';
import { isBetalingOnderweg, type WachtOp } from '../domain/wacht-op.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { EERSTE_BESLUIT } from './inkomensbesluitstukken.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type {
  AanvraagMetToewijzing,
  Inkomenswerkopslag,
  Inkomenswerktransacties,
  Stapmomenten,
} from './inkomenswerkopslag.js';
import { leesVoortgang } from './voortgang.js';
import { trajectBetaling, trajectTotBesluit } from '../domain/verloop.js';
import { terugblikVanaf } from '../../doorlooptijd/domain/terugblik.js';

// R-085 Waar ligt het werk (docs/context/inkomen/regels.md; ADR-0053): per eigen team en per stap hoeveel aanvragen er liggen en hoelang de langst
// wachtende, en van één stap de aanvragen zelf. Geen inwoner of bedrag, en nooit bij wie de aanvraag ligt.

const DOEL: Doel = 'inkomen werk verdelen';
const TEAMLEIDER = 'inkomensteamleider';
const BEKIJKEN = 'stappen raadplegen';
const TEAM = 'inkomensteam';

export type Inkomensstappen = Overzicht<Inkomensstap, WachtOp>;
type Termijn = Staptermijn<'beslistermijn', Termijnstatus>;
export type InkomenszakenInStap = Zaken<Inkomensstap, 'beslistermijn', Termijnstatus>;

interface Geplaatst extends GeplaatsteZaak<Inkomensstap> {
  readonly beslissing: Beslissing;
  /** Is het besluit nog niet bekend (R-061)? */
  readonly loopt: boolean;
}

const dag = (tijdstip: string | null | undefined) => (tijdstip ? dagInNederland(tijdstip) : null);
const vroegste = (dagen: readonly Kalenderdatum[]): Kalenderdatum | null =>
  dagen.reduce<Kalenderdatum | null>((a, b) => (a === null || b < a ? b : a), null);

type Verloop = Awaited<ReturnType<typeof leesVoortgang>>;

/** Wat er na de bekendmaking nog loopt, en sinds wanneer (R-069, R-070). */
async function naBesluit(
  opslag: Inkomenswerkopslag,
  aanvraag: string,
  { voortgang, taken, stukken, reeks, laterBesluit, betaling }: Verloop,
  m: Stapmomenten,
): Promise<NaBesluit> {
  const feiten = new Map((await opslag.feiten(aanvraag)).map((f) => [f.volgnummer, f.vastgelegdOp]));
  const begin = (taak: Vervolgtaak) =>
    dag(isStuktaak(taak) ? stukken.find((s) => s.id === taak.stuk)?.toegevoegdOp : feiten.get(taak.feit)) ?? [];
  const terugvordering = taken.filter((t) => t.soort === 'terugvordering beoordelen');
  const terugvorderingSinds = vroegste(terugvordering.flatMap(begin));
  const nietBetaald = voortgang.rekeningnummerNodig ? dag(m.nietBetaald) : null;
  const bekend = reeks.find((b) => b.volgnummer === EERSTE_BESLUIT)?.bekendmaking?.bekendgemaaktOp;
  return {
    teVersturenSinds:
      reeks.find((b) => b.volgnummer > EERSTE_BESLUIT && b.bekendmaking === undefined)?.besluit.dagtekening ?? null,
    openTaakSinds: vroegste([
      ...(nietBetaald === null ? [] : [nietBetaald]),
      ...taken.filter((t) => !terugvordering.includes(t)).flatMap(begin),
    ]),
    aangebodenOp: laterBesluit === 'wacht op vaststellen' ? dag(m.laterAangeboden) : null,
    betalingSinds: isBetalingOnderweg(betaling) && bekend ? laatsteDag(bekend, dag(m.vervangendeOpdracht)) : null,
    terugvorderingSinds:
      terugvorderingSinds && laatsteDag(terugvorderingSinds, dag(m.laterAangeboden), dag(m.laterTeruggestuurd)),
  };
}

async function plaats(
  opslag: Inkomenswerkopslag,
  a: AanvraagMetToewijzing,
  aanvulling: Aanvulling | undefined,
  m: Stapmomenten,
  gemeente: GemeenteId,
  vandaag: Kalenderdatum,
): Promise<Geplaatst> {
  // Wie nog niets kreeg aangeboden, ligt bij de teamleider, de consulent of de inwoner. Of de consulent van nu haar al oppakte, verandert de stap niet.
  const verloop =
    a.toewijzing !== null && m.aangeboden !== null
      ? await leesVoortgang(
          opslag,
          { ...a, toewijzing: { ...a.toewijzing, opgepakt: true } },
          aanvulling,
          gemeente,
          vandaag,
        )
      : undefined;
  const besluit = verloop?.voortgang.besluit ?? 'geen concept';
  const vraag = aanvulling && { ...standVanDeAanvulling(aanvulling, vandaag), op: aanvulling.verzoek.gevraagdOp };
  return {
    id: a.id,
    team: a.team,
    zaaknummer: a.zaaknummer,
    beslissing: beslissingOver(a.datumVanOntvangst, aanvulling, vandaag),
    loopt: besluit !== 'bekendgemaakt',
    begin: ligtIn({
      toegewezen: a.toewijzing !== null,
      ontvangenOp: a.datumVanOntvangst,
      eersteConsulentOp: dag(m.eersteConsulent),
      stukkenGevraagdOp: vraag && vraag.einde === null ? vraag.op : null,
      stilstandTot: vraag?.einde ?? null,
      besluit,
      aangebodenOp: dag(m.aangeboden),
      teruggestuurdOp: dag(m.teruggestuurd),
      vastgesteldOp: dag(m.vastgesteld),
      na: verloop && besluit === 'bekendgemaakt' ? await naBesluit(opslag, a.id, verloop, m) : null,
    }),
  };
}

function termijnVan(
  { beslissing, loopt }: Geplaatst,
  vandaag: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): Termijn {
  if (!loopt) return GEEN_TERMIJN;
  const { termijn } = termijnNu(beslissing, loopt, vandaag, grenzen);
  return {
    termijn: 'beslistermijn',
    // Zolang de termijn stilstaat, is de laatste dag nog niet bekend.
    einddatum: beslissing.staatStil ? null : beslissing.einddatum,
    termijnstatus: termijn?.status ?? null,
    resterendeDagen: termijn?.resterendeDagen ?? null,
  };
}

export class InkomensstappenBekijken {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen teams; één auditregel per team. */
  async overzicht(teamleider: Inkomensmedewerker): Promise<Inkomensstappen> {
    this.#eisRol(teamleider);
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const vandaag = dagInNederland(this.nu());
      const teams = await opslag.teamsGeleidDoor(teamleider.id);
      const ids = teams.map((t) => t.id);
      const zaken = await this.#geplaatst(opslag, ids, teamleider.gemeente, vandaag);
      const klaar = await opslag.afgerondeAanvragen(ids, terugblikVanaf(vandaag));
      const afgerond = {
        totBesluit: klaar.besluiten.map((z) => ({ team: z.team, traject: trajectTotBesluit(z) })),
        naBesluit: klaar.betalingen.map((z) => ({
          team: z.team,
          traject: trajectBetaling(z.bekendOp, z.uitgevoerdOp),
        })),
      };
      const overzicht = overzichtVan(teams, zaken, afgerond, () => INKOMENSSTAPPEN, WACHT_OP_PER_STAP, vandaag);
      for (const { id } of overzicht.teams) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, BEKIJKEN, id, DOEL, TEAM));
      }
      return overzicht;
    });
  }

  /** De aanvragen in één stap, met een auditregel per aanvraag. Geen inkomensteamleider van dit team: niet gevonden, met één auditregel op het team. */
  async zaken(teamleider: Inkomensmedewerker, team: string, stap: Inkomensstap): Promise<InkomenszakenInStap> {
    this.#eisRol(teamleider);
    const uitkomst = await this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const eigen = (await opslag.teamsGeleidDoor(teamleider.id)).find((t) => t.id === team);
      if (eigen === undefined) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, `${BEKIJKEN} geweigerd`, team, DOEL, TEAM));
        return undefined;
      }
      const vandaag = dagInNederland(this.nu());
      const grenzen = await opslag.signaalgrenzen();
      const zaken = await this.#geplaatst(opslag, [team], teamleider.gemeente, vandaag);
      const gevonden = zakenIn(zaken, stap, vandaag, (zaak) => termijnVan(zaak, vandaag, grenzen));
      for (const { id } of gevonden) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
      }
      const { id, naam } = eigen;
      return { peildatum: vandaag, team: { id, naam }, stap, zaken: gevonden.map((g) => g.zaak) };
    });
    if (uitkomst === undefined) throw new InkomensaanvraagNietGevonden();
    return uitkomst;
  }

  #eisRol(teamleider: Inkomensmedewerker): void {
    if (!heeftDoel(teamleider, TEAMLEIDER, DOEL)) throw new GeenInkomensrol();
  }

  async #geplaatst(
    opslag: Inkomenswerkopslag,
    teams: readonly string[],
    gemeente: GemeenteId,
    vandaag: Kalenderdatum,
  ): Promise<Geplaatst[]> {
    const aanvragen = await opslag.aanvragenInTeams(teams);
    const ids = aanvragen.map((a) => a.id);
    const aanvullingen = await opslag.aanvullingen(ids);
    const momenten = await opslag.stapmomenten(ids);
    const uit: Geplaatst[] = [];
    for (const a of aanvragen) {
      const m = momenten.get(a.id);
      if (m !== undefined) uit.push(await plaats(opslag, a, aanvullingen.get(a.id), m, gemeente, vandaag));
    }
    return uit;
  }
}
