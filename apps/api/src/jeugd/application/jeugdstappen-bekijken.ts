import { wachtOpStukken } from '../../afwijzen/domain/aanvulling.js';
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
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { verjaardag } from '../../kalender/domain/leeftijd.js';
import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import { geldendeAanvulling } from '../domain/aanvulvraag.js';
import { LEEFTIJDSGRENS } from '../domain/bevoegdheid.js';
import { type Besluitstand, eindigdeZonderBesluit } from '../domain/besluit.js';
import { JEUGDSTAPPEN, type Jeugdstap, ligtIn, oudsteTaak, WACHT_OP_PER_STAP } from '../domain/stap.js';
import { lopendeTermijn, type Termijnstatus } from '../domain/termijnstatus.js';
import type { WachtOp } from '../domain/wacht-op.js';
import { beslissingVoor } from './beslissing.js';
import { zonderAfgedane } from './jeugddossier.js';
import {
  auditregelVanMedewerker,
  GeenJeugdrol,
  heeftDoel,
  JeugdaanvraagNietGevonden,
  type Jeugdmedewerker,
} from './jeugdmedewerker.js';
import type { Jeugdaanvraag } from './jeugdopslag.js';
import type {
  JeugdaanvraagMetToewijzing,
  Jeugdwerkopslag,
  Jeugdwerktransacties,
  Stapmomenten,
} from './jeugdwerkopslag.js';
import { voortgangVan } from './jeugdzaken-behandelen.js';
import { openTaakVan } from './toewijzing-volgen.js';
import { trajectAntwoord, trajectTotBesluit } from '../domain/verloop.js';
import { terugblikVanaf } from '../../doorlooptijd/domain/terugblik.js';

// R-084 Waar ligt het werk (docs/context/jeugd/regels.md; ADR-0053): per eigen Jeugdteam en per stap hoeveel aanvragen er liggen en hoelang de langst
// wachtende, en van één stap de aanvragen zelf. Geen kind, ouder of voorziening, en nooit bij wie de aanvraag ligt.

const DOEL: Doel = 'jeugd werk verdelen';
const ROL = 'jeugdteamleider';
const BEKIJKEN = 'stappen raadplegen';

export type Jeugdstappen = Overzicht<Jeugdstap, WachtOp>;
type Termijn = Staptermijn<'beslistermijn', Termijnstatus>;
export type JeugdzakenInStap = Zaken<Jeugdstap, 'beslistermijn', Termijnstatus>;

interface Geplaatst extends GeplaatsteZaak<Jeugdstap> {
  readonly datumVanOntvangst: Kalenderdatum;
  readonly weg: JeugdaanvraagMetToewijzing['weg'];
  readonly uitstel: Jeugdaanvraag['uitstel'];
  readonly aanvulling: Jeugdaanvraag['aanvulling'];
  /** Loopt de beslistermijn nog (R-038)? */
  readonly loopt: boolean;
}

const dag = (tijdstip: string | null | undefined) => (tijdstip ? dagInNederland(tijdstip) : null);

/** Wat er na het eerste aanbieden, een vraag om aanvulling, het intrekken of het sluiten nog speelt. Daarvoor ligt een aanvraag altijd bij de teamleider of de consulent. */
async function leesVerloop(opslag: Jeugdwerkopslag, aanvraag: JeugdaanvraagMetToewijzing, vandaag: Kalenderdatum) {
  const v = await voortgangVan(opslag, aanvraag, vandaag);
  const berichten = v.vastgelegd?.berichten ?? [];
  const stand = v.naarAanbieder?.stand;
  return {
    besluit: v.besluit.stand,
    openTaakSinds: oudsteTaak({
      taken: v.taken,
      uitkomsten: [...v.uitkomsten].sort((a, b) => a.nummer - b.nummer),
      toetsen: v.toetsen,
      afgesloten: v.afgesloten,
      twaalfOp: v.geboren && verjaardag(v.geboren, LEEFTIJDSGRENS),
      ontvangenOp: aanvraag.datumVanOntvangst,
      toewijzingstaakOp: (v.vastgelegd && openTaakVan(v.vastgelegd, v.afgesloten)?.tijdstip) ?? null,
      retouren: berichten.flatMap((b) => b.retour?.ontvangenOp ?? []).sort((a, b) => Date.parse(a) - Date.parse(b)),
      retourenGezien: Math.max(aanvraag.retourenBijSluiten ?? 0, ...v.afgesloten.map((a) => a.retourenGezien ?? 0)),
      bekendgemaakt: v.besluit.stand === 'bekendgemaakt',
      gezagOnzekerOp: v.naVerwijzing?.gezagOnzekerOp ?? null,
      geblokkeerdSinds: v.naVerwijzing?.geblokkeerdSinds ?? null,
    }),
    wachtOpAanbiederSinds: stand === 'klaargezet' || stand === 'verzonden' ? dag(berichten.at(-1)?.gemaaktOp) : null,
  };
}

const ZONDER_VERLOOP = {
  besluit: 'geen concept' as Besluitstand,
  openTaakSinds: null,
  wachtOpAanbiederSinds: null,
};

export class JeugdstappenBekijken {
  constructor(
    private readonly transacties: Jeugdwerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen Jeugdteams; één auditregel per team. */
  async overzicht(teamleider: Jeugdmedewerker): Promise<Jeugdstappen> {
    this.#eisRol(teamleider);
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const vandaag = dagInNederland(this.nu());
      const teams = await opslag.teamsGeleidDoor(teamleider.id);
      const ids = teams.map((t) => t.id);
      const zaken = await this.#geplaatst(opslag, ids, vandaag);
      const klaar = await opslag.afgerondeAanvragen(ids, terugblikVanaf(vandaag));
      const afgerond = {
        totBesluit: klaar.besluiten.map((z) => ({ team: z.team, traject: trajectTotBesluit(z) })),
        naBesluit: klaar.antwoorden.map((z) => ({
          team: z.team,
          traject: trajectAntwoord(z.bekendOp, z.goedgekeurdOp),
        })),
      };
      const overzicht = overzichtVan(teams, zaken, afgerond, () => JEUGDSTAPPEN, WACHT_OP_PER_STAP, vandaag);
      for (const { id } of overzicht.teams) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, BEKIJKEN, id, DOEL, 'team'));
      }
      return overzicht;
    });
  }

  /** De aanvragen in één stap, met een auditregel per aanvraag. Geen jeugdteamleider van dit team: 404 met één auditregel op het team. */
  async zaken(teamleider: Jeugdmedewerker, team: string, stap: Jeugdstap): Promise<JeugdzakenInStap> {
    this.#eisRol(teamleider);
    const uitkomst = await this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const eigen = (await opslag.teamsGeleidDoor(teamleider.id)).find((t) => t.id === team);
      if (eigen === undefined) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, `${BEKIJKEN} geweigerd`, team, DOEL, 'team'));
        return undefined;
      }
      const vandaag = dagInNederland(this.nu());
      const grenzen = await opslag.signaalgrenzen();
      const gevonden = zakenIn(await this.#geplaatst(opslag, [team], vandaag), stap, vandaag, (zaak) =>
        termijnVan(zaak, vandaag, grenzen),
      );
      for (const { id } of gevonden) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
      }
      const { id, naam } = eigen;
      return { peildatum: vandaag, team: { id, naam }, stap, zaken: gevonden.map((g) => g.zaak) };
    });
    if (uitkomst === undefined) throw new JeugdaanvraagNietGevonden();
    return uitkomst;
  }

  #eisRol(teamleider: Jeugdmedewerker): void {
    if (!heeftDoel(teamleider, ROL, DOEL)) throw new GeenJeugdrol();
  }

  async #geplaatst(opslag: Jeugdwerkopslag, teams: readonly string[], vandaag: Kalenderdatum): Promise<Geplaatst[]> {
    const aanvragen = await zonderAfgedane(opslag, await opslag.aanvragenInTeams(teams));
    const momenten = await opslag.stapmomenten(aanvragen.map((a) => a.id));
    const uit: Geplaatst[] = [];
    for (const a of aanvragen) {
      const m = momenten.get(a.id);
      if (m === undefined) continue;
      uit.push(await plaats(opslag, a, m, vandaag));
    }
    return uit;
  }
}

async function plaats(
  opslag: Jeugdwerkopslag,
  a: JeugdaanvraagMetToewijzing,
  m: Stapmomenten,
  vandaag: Kalenderdatum,
): Promise<Geplaatst> {
  const gesloten = a.geslotenOp !== null;
  const wacht = wachtOpStukken(geldendeAanvulling(a.aanvulling), vandaag);
  const verder =
    gesloten || (a.toewijzing !== null && (m.aangeboden !== null || m.ingetrokken || wacht?.einde === null));
  const { besluit, openTaakSinds, wachtOpAanbiederSinds } = verder
    ? await leesVerloop(opslag, a, vandaag)
    : ZONDER_VERLOOP;
  return {
    id: a.id,
    team: a.team,
    zaaknummer: a.zaaknummer,
    datumVanOntvangst: a.datumVanOntvangst,
    weg: a.weg,
    uitstel: a.uitstel,
    aanvulling: a.aanvulling,
    loopt: !gesloten && besluit !== 'bekendgemaakt' && !eindigdeZonderBesluit(besluit),
    begin: ligtIn({
      gesloten,
      toegewezen: a.toewijzing !== null,
      ontvangenOp: a.datumVanOntvangst,
      eersteConsulentOp: dag(m.eersteConsulent),
      zonderConsulentSinds: dag(m.zonderConsulentSinds),
      besluit,
      aangebodenOp: dag(m.aangeboden),
      teruggestuurdOp: dag(m.teruggestuurd),
      vastgesteldOp: m.vastgesteldOp,
      stukkenGevraagdOp: wacht?.einde === null ? wacht.gevraagdOp : null,
      stilstandTot: wacht?.einde ?? null,
      openTaakSinds,
      wachtOpAanbiederSinds,
    }),
  };
}

function termijnVan(zaak: Geplaatst, vandaag: Kalenderdatum, grenzen: readonly Signaalgrensrij[]): Termijn {
  if (!zaak.loopt) return GEEN_TERMIJN;
  const beslissing = beslissingVoor(zaak, vandaag);
  const { einddatum } = beslissing;
  const lopend = lopendeTermijn({ ...beslissing, loopt: true }, vandaag, grenzen);
  return {
    termijn: 'beslistermijn',
    einddatum,
    termijnstatus: lopend?.status ?? null,
    resterendeDagen: lopend?.resterendeDagen ?? null,
  };
}
