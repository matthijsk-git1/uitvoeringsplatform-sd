import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { auditInNieuweTransactie, metAuditBijBezet } from '../../bezet/melding-bezet.js';
import { MeldingNietGevonden } from '../../wmo-melding/application/melding-inzien.js';
import type { Medewerker } from '../../wmo-melding/application/poorten.js';
import { GeenTeamleider } from '../../wmo-melding/application/teamwerkvoorraad-bekijken.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { type Kalenderdatum, kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { datumInNederland } from '../../raadplegingen/domain/raadpleging.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import { isTeamleiderVanTeam, type Teamrol } from '../../wmo-melding/domain/team.js';
import {
  type Bewaarcategorie,
  bewaringVanZaak,
  type BewaringVanZaak,
  GEEN_CATEGORIE,
} from '../domain/bewaartermijn.js';
import {
  geldendeUitzondering,
  plaatsOpDeLijst,
  type PlaatsOpDeLijst,
  type StandVanDeControle,
  toetsUitzondering,
  type Uitzonderingsfout,
  type Vernietigingsoordeel,
} from '../domain/vernietigingslijst.js';
import type { ZaakVoorBewaring } from './bewaring-afleiden.js';

// R-035 De vernietigingslijst en de controle (docs/context/archief/regels.md; ADR-0041, optie 1A en 2A). De lijst
// wordt bij elke opvraging afgeleid; de teamleider van het team van de zaak geeft akkoord of zondert uit. Wat is
// uitgezonderd, staat in een eigen overzicht met de reden (GC-267). Het systeem vernietigt hier niets (R-036).

const DOEL: Doel = 'bewaartermijn bewaken';
const ZAKEN_TEGELIJK = 500;

/** Een afgeronde zaak die op de lijst kan staan, voordat de audit is gelezen. */
export interface Kandidaat {
  readonly melding: string;
  /** Het zaaknummer (R-051). */
  readonly zaaknummer: string;
  /** De dag waarop de beschikking is bekendgemaakt. */
  readonly bekendgemaaktOp: Kalenderdatum;
}

export interface NieuwOordeel {
  readonly zaak: string;
  readonly oordeel: 'akkoord' | 'uitzondering';
  readonly reden: string | null;
  readonly einddatum: Kalenderdatum | null;
  readonly door: string;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
  readonly laatsteWijziging: Kalenderdatum;
}

/** De vrije tekst en de naam bij een uitzondering; alleen voor het overzicht van uitgezonderde zaken. */
export interface VastgelegdeUitzondering {
  readonly reden: string;
  /** De weergavenaam van wie haar vastlegde, of null als die er niet is. */
  readonly door: string | null;
}

/** Alles in één transactie in de database van één gemeente. */
export interface Vernietigingslijstopslag {
  /** De teams waarvan de medewerker teamleider is. */
  teamsAlsTeamleider(medewerker: string): Promise<string[]>;
  /** De afgeronde zaken met een bekendgemaakte beschikking die bij een van de teams liggen. */
  kandidaten(teams: readonly string[]): Promise<Kandidaat[]>;
  categorieen(): Promise<Bewaarcategorie[]>;
  /**
   * De eerste stap van een oordeel (ADR-0033): een lock op de melding tot het einde van de transactie. Geeft het
   * team en het zaaknummer van de melding, of undefined als de gemeente haar niet kent.
   */
  vergrendelMelding(id: string): Promise<{ readonly team: string; readonly zaaknummer: string } | undefined>;
  teamrollenVan(team: string, medewerker: string): Promise<Teamrol[]>;
  /** De zaken met hun auditregels (R-034); een melding die er niet is, ontbreekt. */
  zaken(meldingen: readonly string[]): Promise<ReadonlyMap<string, ZaakVoorBewaring>>;
  /** De oordelen per zaak, op volgorde; een zaak zonder oordeel ontbreekt. */
  oordelen(meldingen: readonly string[]): Promise<ReadonlyMap<string, readonly Vernietigingsoordeel[]>>;
  /** De reden en de naam per volgnummer van een uitzondering. */
  uitzonderingen(volgnummers: readonly number[]): Promise<ReadonlyMap<number, VastgelegdeUitzondering>>;
  voegOordeelToe(oordeel: NieuwOordeel): Promise<void>;
  schrijfAudit(regel: AuditRegel): Promise<void>;
}

export interface Vernietigingslijsttransacties {
  /** Een lock_timeout wordt `MeldingBezet` (ADR-0033, aanvulling 2026-11-14). */
  binnen<T>(gemeente: GemeenteId, werk: (opslag: Vernietigingslijstopslag) => Promise<T>): Promise<T>;
}

/** Een zaak op de vernietigingslijst zoals de teamleider haar ziet: vaste velden, zonder inhoud. */
export interface Lijstregel {
  /** Het ID van de melding. */
  readonly zaak: string;
  /** Het nummer waaronder de zaak bekend is (R-051). */
  readonly zaaknummer: string;
  readonly categorie: { readonly nummer: string; readonly omschrijving: string };
  readonly grondslag: string;
  readonly laatsteWijziging: Kalenderdatum;
  readonly vroegsteDagVanVernietigen: Kalenderdatum;
  /** Tot en met wanneer de voorziening was toegekend, of null als dat niet vastligt (AUD-085). */
  readonly toegekendTot: Kalenderdatum | null;
  readonly stand: StandVanDeControle;
}

/**
 * De vaste velden van een regel (R-035). Een test bewaakt dat er geen veld bij komt, zodat er niet ongemerkt
 * persoonsgegevens in de lijst komen, zoals bij de teamwerkvoorraad (T4).
 */
export const VERNIETIGINGSLIJST_VELDEN = [
  'zaak',
  'zaaknummer',
  'categorie',
  'grondslag',
  'laatsteWijziging',
  'vroegsteDagVanVernietigen',
  'toegekendTot',
  'stand',
] as const satisfies readonly (keyof Lijstregel)[];

export interface Vernietigingslijst {
  readonly peildatum: Kalenderdatum;
  readonly zaken: readonly Lijstregel[];
}

/** Een zaak die is uitgezonderd (GC-267). Van de zaak niet meer dan op de lijst; de reden is vrije tekst van de teamleider. */
export interface UitgezonderdeZaak {
  /** Het ID van de melding. */
  readonly zaak: string;
  readonly zaaknummer: string;
  readonly laatsteWijziging: Kalenderdatum;
  readonly uitgezonderdTotEnMet: Kalenderdatum;
  readonly reden: string;
  /** De weergavenaam van wie het vastlegde, of null als die er niet is. */
  readonly door: string | null;
  readonly vastgelegdOp: Kalenderdatum;
  /** Welk oordeel dit is; gaat mee als iemand de einddatum wijzigt. */
  readonly uitzondering: number;
}

/** Een test bewaakt dat er geen veld bij komt. */
export const UITGEZONDERDE_ZAAK_VELDEN = [
  'zaak',
  'zaaknummer',
  'laatsteWijziging',
  'uitgezonderdTotEnMet',
  'reden',
  'door',
  'vastgelegdOp',
  'uitzondering',
] as const satisfies readonly (keyof UitgezonderdeZaak)[];

export interface UitgezonderdeZaken {
  readonly peildatum: Kalenderdatum;
  readonly zaken: readonly UitgezonderdeZaak[];
}

function regelVoor(
  zaak: string,
  zaaknummer: string,
  bewaring: BewaringVanZaak,
  toegekendTot: Kalenderdatum | null,
  stand: StandVanDeControle,
): Lijstregel {
  return {
    zaak,
    zaaknummer,
    categorie: bewaring.categorie,
    grondslag: bewaring.grondslag,
    laatsteWijziging: bewaring.laatsteWijziging,
    vroegsteDagVanVernietigen: bewaring.vroegsteDagVanVernietigen,
    toegekendTot,
    stand,
  };
}

const isTeamleider = (medewerker: Medewerker): boolean =>
  medewerker.rollen.includes('teamleider') && toetsDoel(medewerker.rollen, DOEL).toegestaan;

/**
 * De vroegste dag waarop een zaak met deze dag van bekendmaken vernietigd zou mogen worden: de laatste wijziging is
 * nooit eerder dan het bekendmaken (dat is zelf een vastlegging). Zo hoeft de audit alleen gelezen te worden van
 * zaken die op de lijst kunnen staan.
 */
export function kanOpDeLijst(
  kandidaat: Pick<Kandidaat, 'bekendgemaaktOp'>,
  kortsteTermijn: number,
  peildatum: Kalenderdatum,
): boolean {
  const jaar = Number(kandidaat.bekendgemaaktOp.slice(0, 4)) + kortsteTermijn;
  return `${String(jaar).padStart(4, '0')}${kandidaat.bekendgemaaktOp.slice(4)}` < peildatum;
}

/** Een afgeronde zaak met een categorie, en waar ze op de peildatum staat. */
interface GelezenZaak {
  readonly zaak: string;
  readonly zaaknummer: string;
  readonly bewaring: BewaringVanZaak;
  readonly toegekendTot: Kalenderdatum | null;
  readonly oordelen: readonly Vernietigingsoordeel[];
  readonly plaats: PlaatsOpDeLijst;
}

/**
 * De vernietigingslijst en de uitgezonderde zaken van de teams waarvan je teamleider bent (R-035). Vereist de rol
 * teamleider in het token én een lidmaatschap als teamleider; zonder de rol 403 zonder auditregel, zoals de
 * teamwerkvoorraad (T6). Elke getoonde zaak geeft een auditregel `raadplegen`; een lege lijst geeft er geen. Niemand zet
 * een zaak op de lijst.
 */
export class VernietigingslijstBekijken {
  constructor(
    private readonly transacties: Vernietigingslijsttransacties,
    private readonly vandaag: () => Kalenderdatum,
  ) {}

  /** Wat het langst aan de beurt is eerst; bij een gelijke dag op het ID van de zaak. */
  async voor(teamleider: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<Vernietigingslijst> {
    const zaken = await this.#toon(
      teamleider,
      peildatum,
      () => true,
      async (_, gelezen) =>
        gelezen
          .flatMap(({ zaak, zaaknummer, bewaring, toegekendTot, plaats }) =>
            plaats.opDeLijst ? regelVoor(zaak, zaaknummer, bewaring, toegekendTot, plaats.stand) : [],
          )
          .sort(
            (a, b) =>
              a.vroegsteDagVanVernietigen.localeCompare(b.vroegsteDagVanVernietigen) || a.zaak.localeCompare(b.zaak),
          ),
    );
    return { peildatum, zaken };
  }

  /** Wat het eerst weer op de lijst komt, staat eerst. Alleen van een zaak met een geldende uitzondering leest dit de audit. */
  async uitgezonderd(teamleider: Medewerker, peildatum: Kalenderdatum = this.vandaag()): Promise<UitgezonderdeZaken> {
    const zaken = await this.#toon(
      teamleider,
      peildatum,
      (oordelen) => geldendeUitzondering(oordelen, peildatum) !== null,
      async (opslag, gelezen) => {
        const uitgezonderd = gelezen.flatMap((zaak) => {
          const oordeel = geldendeUitzondering(zaak.oordelen, peildatum);
          return !zaak.plaats.opDeLijst && zaak.plaats.reden === 'uitgezonderd' && oordeel !== null
            ? { zaak, oordeel }
            : [];
        });
        const vastgelegd = await opslag.uitzonderingen(uitgezonderd.map(({ oordeel }) => oordeel.volgnummer));
        return uitgezonderd
          .map(({ zaak: { zaak, zaaknummer, bewaring }, oordeel }) => ({
            zaak,
            zaaknummer,
            laatsteWijziging: bewaring.laatsteWijziging,
            uitgezonderdTotEnMet: oordeel.einddatum,
            reden: vastgelegd.get(oordeel.volgnummer)?.reden ?? '',
            door: vastgelegd.get(oordeel.volgnummer)?.door ?? null,
            vastgelegdOp: oordeel.dag,
            uitzondering: oordeel.volgnummer,
          }))
          .sort((a, b) => a.uitgezonderdTotEnMet.localeCompare(b.uitgezonderdTotEnMet) || a.zaak.localeCompare(b.zaak));
      },
    );
    return { peildatum, zaken };
  }

  /** De zaken van de eigen teams waarvan de oordelen passen; wat `kies` ervan teruggeeft, krijgt een auditregel. */
  async #toon<T extends { readonly zaak: string }>(
    teamleider: Medewerker,
    peildatum: Kalenderdatum,
    past: (oordelen: readonly Vernietigingsoordeel[]) => boolean,
    kies: (opslag: Vernietigingslijstopslag, gelezen: readonly GelezenZaak[]) => Promise<readonly T[]>,
  ): Promise<readonly T[]> {
    if (!isTeamleider(teamleider)) throw new GeenTeamleider();

    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const teams = await opslag.teamsAlsTeamleider(teamleider.id);
      if (teams.length === 0) return [];
      const categorieen = await opslag.categorieen();
      if (categorieen.length === 0) return [];
      const kortste = Math.min(...categorieen.map((c) => c.bewaartermijnJaren));

      const nummers = new Map(
        (await opslag.kandidaten(teams))
          .filter((k) => kanOpDeLijst(k, kortste, peildatum))
          .map((k) => [k.melding, k.zaaknummer]),
      );
      const kandidaten = [...nummers.keys()];
      const gelezen: GelezenZaak[] = [];
      // In delen: van elke zaak komen alle auditregels mee, en dat zijn er bij duizenden zaken te veel om tegelijk vast te houden.
      for (let vanaf = 0; vanaf < kandidaten.length; vanaf += ZAKEN_TEGELIJK) {
        const deel = kandidaten.slice(vanaf, vanaf + ZAKEN_TEGELIJK);
        const oordelen = await opslag.oordelen(deel);
        const passend = deel.filter((melding) => past(oordelen.get(melding) ?? []));
        if (passend.length === 0) continue;
        for (const [zaak, { afhandeling, sporen, toegekendTot }] of await opslag.zaken(passend)) {
          const bewaring = bewaringVanZaak(afhandeling, sporen, categorieen, peildatum);
          if (bewaring === GEEN_CATEGORIE) continue;
          const vanDeZaak = oordelen.get(zaak) ?? [];
          const plaats = plaatsOpDeLijst(bewaring, toegekendTot, vanDeZaak, peildatum);
          gelezen.push({
            zaak,
            zaaknummer: nummers.get(zaak) ?? '',
            bewaring,
            toegekendTot,
            oordelen: vanDeZaak,
            plaats,
          });
        }
      }
      const getoond = await kies(opslag, gelezen);
      for (const { zaak } of getoond) {
        await opslag.schrijfAudit({
          actor: teamleider.id,
          actortype: 'medewerker',
          handeling: 'raadplegen',
          objecttype: 'melding',
          objectId: zaak,
          doel: DOEL,
        });
      }
      return getoond;
    });
  }
}

/**
 * De zaak staat nu niet op de vernietigingslijst, ze heeft al akkoord, of de uitzondering die iemand wijzigt geldt niet
 * meer: 409, er is niets vastgelegd.
 */
export class OordeelNietMogelijk extends Error {
  constructor(readonly reden: 'niet op de lijst' | 'al akkoord' | 'uitzondering geldt niet meer') {
    super(`Oordeel niet mogelijk: ${reden}`);
    this.name = 'OordeelNietMogelijk';
  }
}

/** Een uitzondering zonder reden of zonder einddatum in de toekomst: 422 (R-035). */
export class OngeldigeUitzondering extends Error {
  constructor(readonly reden: Uitzonderingsfout) {
    super(`Ongeldige uitzondering: ${reden}`);
    this.name = 'OngeldigeUitzondering';
  }
}

export interface Uitzonderinginvoer {
  readonly reden?: string | undefined;
  readonly einddatum?: Kalenderdatum | undefined;
  /** De uitzondering uit het overzicht die iemand vervangt; zonder dit gaat het om een zaak op de lijst. */
  readonly vervangt?: number | undefined;
}

type Weigering = 'niet gevonden' | OordeelNietMogelijk | OngeldigeUitzondering;
type Uitkomst = { readonly regel: Lijstregel | null } | { readonly weigering: Weigering };

const HANDELING = { akkoord: 'akkoord op vernietigen', uitzondering: 'uitzonderen van vernietigen' } as const;

/**
 * Het oordeel van de teamleider over een zaak op de lijst (R-035): akkoord, of uitzonderen met een reden en een
 * einddatum. Altijd op de echte klok, nooit op een peildatum. Een oordeel is een nieuwe rij en verandert niet meer;
 * het is geen vastlegging bij de zaak (R-034). Wie geen teamleider van het team is, krijgt 404 met een auditregel;
 * zonder de rol 403. [P] Een zaak die niet op de lijst staat of al akkoord heeft: 409 met een auditregel. Een andere
 * einddatum voor een uitgezonderde zaak is ook een nieuw oordeel, met een eigen reden (GC-268).
 */
export class VernietigingOordelen {
  constructor(
    private readonly transacties: Vernietigingslijsttransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** Geeft de regel zoals ze nu op de lijst staat. */
  async geefAkkoord(teamleider: Medewerker, zaak: string): Promise<Lijstregel> {
    const regel = await this.oordeel(teamleider, zaak, 'akkoord', {});
    if (regel === null) throw new Error('Na een akkoord staat de zaak op de lijst');
    return regel;
  }

  /**
   * Na het uitzonderen staat de zaak niet meer op de lijst. Met `vervangt` krijgt een uitgezonderde zaak een andere
   * einddatum, alleen als de uitzondering die de teamleider zag nog geldt.
   */
  async zonderUit(teamleider: Medewerker, zaak: string, invoer: Uitzonderinginvoer): Promise<void> {
    await this.oordeel(teamleider, zaak, 'uitzondering', invoer);
  }

  private async oordeel(
    teamleider: Medewerker,
    id: string,
    soort: 'akkoord' | 'uitzondering',
    invoer: Uitzonderinginvoer,
  ): Promise<Lijstregel | null> {
    if (!isTeamleider(teamleider)) throw new GeenTeamleider();
    const tijdstip = this.nu();
    const vandaag = kalenderdatum(datumInNederland(tijdstip));
    const audit = (handeling: string): AuditRegel => ({
      actor: teamleider.id,
      actortype: 'medewerker',
      handeling,
      objecttype: 'melding',
      objectId: id,
      doel: DOEL,
    });

    const bezet = auditInNieuweTransactie(this.transacties, teamleider.gemeente, audit(`${HANDELING[soort]} bezet`));
    const uitkomst = await metAuditBijBezet(
      () =>
        this.transacties.binnen(teamleider.gemeente, async (opslag): Promise<Uitkomst> => {
          const weiger = async (weigering: Weigering): Promise<Uitkomst> => {
            await opslag.schrijfAudit(audit(`${HANDELING[soort]} geweigerd`));
            return { weigering };
          };
          const melding = await opslag.vergrendelMelding(id);
          if (melding === undefined) return weiger('niet gevonden');
          if (!isTeamleiderVanTeam(await opslag.teamrollenVan(melding.team, teamleider.id))) {
            return weiger('niet gevonden');
          }
          const zaak = (await opslag.zaken([id])).get(id);
          if (zaak === undefined) return weiger('niet gevonden');
          const bewaring = bewaringVanZaak(zaak.afhandeling, zaak.sporen, await opslag.categorieen(), vandaag);
          const oordelen = (await opslag.oordelen([id])).get(id) ?? [];
          const plaats = plaatsOpDeLijst(bewaring, zaak.toegekendTot, oordelen, vandaag);
          const { vervangt } = invoer;
          const uitgezonderd = !plaats.opDeLijst && plaats.reden === 'uitgezonderd';
          const past =
            vervangt === undefined
              ? plaats.opDeLijst
              : uitgezonderd && geldendeUitzondering(oordelen, vandaag)?.volgnummer === vervangt;
          if (bewaring === GEEN_CATEGORIE || !past) {
            return weiger(
              new OordeelNietMogelijk(vervangt === undefined ? 'niet op de lijst' : 'uitzondering geldt niet meer'),
            );
          }
          if (soort === 'akkoord' && plaats.opDeLijst && plaats.stand === 'akkoord') {
            return weiger(new OordeelNietMogelijk('al akkoord'));
          }
          if (soort === 'uitzondering') {
            const fout = toetsUitzondering(invoer.reden, invoer.einddatum, vandaag);
            if (fout !== null) return weiger(new OngeldigeUitzondering(fout));
          }

          await opslag.voegOordeelToe({
            zaak: id,
            oordeel: soort,
            reden: soort === 'uitzondering' ? (invoer.reden ?? '').trim() : null,
            einddatum: soort === 'uitzondering' ? (invoer.einddatum ?? null) : null,
            door: teamleider.id,
            tijdstip,
            laatsteWijziging: bewaring.laatsteWijziging,
          });
          await opslag.schrijfAudit(audit(HANDELING[soort]));
          return {
            regel:
              soort === 'akkoord' ? regelVoor(id, melding.zaaknummer, bewaring, zaak.toegekendTot, 'akkoord') : null,
          };
        }),
      bezet,
    );

    if ('regel' in uitkomst) return uitkomst.regel;
    if (uitkomst.weigering === 'niet gevonden') throw new MeldingNietGevonden();
    throw uitkomst.weigering;
  }
}
