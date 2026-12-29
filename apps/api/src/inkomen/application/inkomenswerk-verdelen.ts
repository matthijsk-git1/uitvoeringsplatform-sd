import type { Signaalgrensrij } from '../../signaalgrens/domain/signaalgrens.js';
import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zakenZonderEmail } from '../../kennisgeving/domain/kennisgeving.js';
import { opNaamDanId } from '../../volgorde.js';
import type { Zaakverwijzing } from '../../zaakverwijzing.js';
import { type Aanvulling, type Beslissing, beslissingOver } from '../domain/aanvulling.js';
import { type LopendeTermijn, termijnNu } from '../domain/termijnstatus.js';
import { type Inkomensstand, opBeslisdatum, standVan, toetsToewijzing, type Toewijsfout } from '../domain/toewijzen.js';
import { type WachtOp, wachtOp } from '../domain/wacht-op.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
import { type BijstandswerkRegel, voortgangVan } from './voortgang.js';
import { werkOnderLock } from './eigen-aanvraag.js';
import { auditregelVanMedewerker, GeenInkomensrol, heeftDoel, type Inkomensmedewerker } from './inkomensmedewerker.js';
import type { AanvraagMetToewijzing, Inkomenswerktransacties } from './inkomenswerkopslag.js';

// R-072 Verdelen (docs/context/inkomen/regels.md): de inkomensteamleider ziet van de aanvragen van het eigen team vaste velden zonder de inhoud, en
// wijst toe. In één transactie met een lock op het team en op de aanvraag, zoals bij Jeugd (R-041 van jeugd).
// - Geen inkomensteamleider van dit team, de aanvraag bestaat niet, of `naar` is geen inkomensconsulent van het team: niet gevonden.
// - De aanvraag ligt niet meer bij wie de teamleider zag (`van`): `toewijzing veranderd`.
// - Naar een ander team, of het werk van een consulent in één keer, kan hier nog niet.

const DOEL: Doel = 'inkomen werk verdelen';
const TEAMLEIDER = 'inkomensteamleider';

/** Een invoerfout met een vaste reden, zonder gegevens van de aanvraag. */
export class ToewijzenGeweigerd extends Error {
  constructor(readonly reden: Toewijsfout) {
    super(`Ongeldige invoer: ${reden}`);
    this.name = 'ToewijzenGeweigerd';
  }
}

/** De aanvraag ligt intussen bij een ander dan het verzoek noemde; er is niets gewijzigd. */
export class ToewijzingVeranderd extends Error {
  readonly reden = 'toewijzing veranderd';

  constructor() {
    super('De aanvraag is intussen aan een ander toegewezen');
    this.name = 'ToewijzingVeranderd';
  }
}

export interface InkomensteamRegel {
  readonly id: string;
  /** Het zaaknummer (R-051 van wmo-melding). */
  readonly zaaknummer: string;
  readonly datumVanOntvangst: Kalenderdatum;
  readonly beslissing: Beslissing;
  /** Hoe dringend het besluit is (R-061); null als er nu geen termijn loopt. */
  readonly termijn: LopendeTermijn | null;
  readonly stand: Inkomensstand;
  /** Intern ID van de inkomensconsulent, of null. */
  readonly consulent: string | null;
  /** Wie nu aan zet is, en niets over de inhoud. */
  readonly wachtOp: WachtOp;
}

export interface InkomensteamMetWerk {
  readonly id: string;
  readonly naam: string;
  readonly consulenten: readonly { readonly id: string; readonly naam: string | null }[];
  readonly aanvragen: readonly InkomensteamRegel[];
  /** De aanvragen waarbij de e-mail over een bericht na 48 uur nog niet weg is (R-037 van wmo-melding); nooit het adres of het bericht. */
  readonly emailNietVerstuurd: readonly Zaakverwijzing[];
}

/** Vaste velden zonder de inhoud (R-072, IN-I5): geen inwoner, inkomen, vermogen of reden. Een test bewaakt ze. */
export const INKOMENSTEAM_VELDEN = {
  team: ['id', 'naam', 'consulenten', 'aanvragen', 'emailNietVerstuurd'],
  aanvraag: ['id', 'zaaknummer', 'datumVanOntvangst', 'beslissing', 'termijn', 'stand', 'consulent', 'wachtOp'],
} as const satisfies {
  readonly team: readonly (keyof InkomensteamMetWerk)[];
  readonly aanvraag: readonly (keyof InkomensteamRegel)[];
};

export interface Toewijsverzoek {
  /** Bij wie de aanvraag lag toen de teamleider de lijst zag, of null. */
  readonly van: string | null;
  readonly naar: string;
  readonly reden?: string | undefined;
  readonly toelichting?: string | undefined;
}

/** Wat er met een besluit is gebeurd, voor een aanvraag waarbij er een is aangeboden; anders ligt ze bij de teamleider, de consulent of de inwoner. */
type Bijzonder = Pick<BijstandswerkRegel, 'besluit' | 'wachtOp'>;

function regelVan(
  { id, zaaknummer, datumVanOntvangst, toewijzing }: AanvraagMetToewijzing,
  aanvulling: Aanvulling | undefined,
  gelezen: Bijzonder | undefined,
  vandaag: Kalenderdatum,
  grenzen: readonly Signaalgrensrij[],
): InkomensteamRegel {
  const beslissing = beslissingOver(datumVanOntvangst, aanvulling, vandaag);
  const stand = standVan(toewijzing);
  const loopt = gelezen?.besluit !== 'bekendgemaakt';
  const zonderBesluit = {
    stand,
    wachtOpStukken: beslissing.staatStil,
    besluit: 'geen concept',
    taakOpen: false,
    laterBesluit: null,
    betaling: null,
  } as const;
  return {
    id,
    zaaknummer,
    datumVanOntvangst,
    ...termijnNu(beslissing, loopt, vandaag, grenzen),
    stand,
    consulent: toewijzing?.consulent ?? null,
    wachtOp: gelezen?.wachtOp ?? wachtOp(zonderBesluit),
  };
}

export class InkomenswerkVerdelen {
  constructor(
    private readonly transacties: Inkomenswerktransacties,
    /** Het tijdstip van nu, ISO met tijdzone. */
    private readonly nu: () => string,
  ) {}

  /** De eigen teams met hun consulenten en aanvragen; een auditregel per team en per aanvraag. */
  async teams(teamleider: Inkomensmedewerker): Promise<InkomensteamMetWerk[]> {
    if (!heeftDoel(teamleider, TEAMLEIDER, DOEL)) throw new GeenInkomensrol();
    return this.transacties.binnen(teamleider.gemeente, async (opslag) => {
      const teams = [...(await opslag.teamsGeleidDoor(teamleider.id))].sort(opNaamDanId);
      const ids = teams.map((t) => t.id);
      const consulenten = [...(await opslag.consulentenVan(ids))].sort(opNaamDanId);
      const aanvragen = await opslag.aanvragenInTeams(ids);
      const aanvullingen = await opslag.aanvullingen(aanvragen.map((a) => a.id));
      const vandaag = dagInNederland(this.nu());
      const teamVan = new Map(aanvragen.map((a) => [a.id, a.team]));
      const zonderEmail = zakenZonderEmail(await opslag.openKennisgevingen(ids), this.nu());
      // Alleen wat ooit is aangeboden, kan bij een ander liggen of besloten zijn; de rest volgt uit de toewijzing en de vraag om stukken.
      const aangeboden = await opslag.ooitAangeboden(aanvragen.filter((a) => a.toewijzing?.opgepakt).map((a) => a.id));
      const gelezen = new Map<string, Bijzonder>();
      for (const a of aanvragen) {
        if (!aangeboden.has(a.id)) continue;
        gelezen.set(a.id, await voortgangVan(opslag, a, aanvullingen.get(a.id), teamleider.gemeente, vandaag));
      }
      const besloten = (id: string) => gelezen.get(id)?.besluit === 'bekendgemaakt';
      const grenzen = await opslag.signaalgrenzen();
      const uit = teams.map(({ id, naam }): InkomensteamMetWerk => ({
        id,
        naam,
        consulenten: consulenten.filter((c) => c.team === id).map((c) => ({ id: c.id, naam: c.naam })),
        aanvragen: aanvragen
          .filter((a) => a.team === id)
          .map((a) => regelVan(a, aanvullingen.get(a.id), gelezen.get(a.id), vandaag, grenzen))
          .sort((a, b) => Number(besloten(a.id)) - Number(besloten(b.id)) || opBeslisdatum(a, b)),
        emailNietVerstuurd: zonderEmail.filter((zaak) => teamVan.get(zaak.id) === id),
      }));
      for (const team of uit) {
        await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', team.id, DOEL, 'inkomensteam'));
        for (const { id } of team.aanvragen) {
          await opslag.schrijfAudit(auditregelVanMedewerker(teamleider, 'raadplegen', id, DOEL));
        }
      }
      return uit;
    });
  }

  async wijsToe(
    teamleider: Inkomensmedewerker,
    id: string,
    verzoek: Toewijsverzoek,
  ): Promise<{ readonly id: string; readonly consulent: string }> {
    const regel = (handeling: string) => auditregelVanMedewerker(teamleider, handeling, id, DOEL);
    const nietGevonden = { weigering: new InkomensaanvraagNietGevonden() };
    return werkOnderLock(
      this.transacties,
      teamleider,
      regel,
      'toewijzen',
      async (opslag) => {
        if (!heeftDoel(teamleider, TEAMLEIDER, DOEL)) return nietGevonden;
        const gezien = await opslag.aanvraag(id);
        if (gezien === undefined) return nietGevonden;
        await opslag.vergrendelTeam(gezien.team);
        await opslag.vergrendelAanvraag(id);
        // Onder de locks opnieuw: wie haar heeft en wie het team leidt, kan net zijn veranderd.
        const aanvraag = await opslag.aanvraag(id);
        const eigen = (await opslag.teamsGeleidDoor(teamleider.id)).some((t) => t.id === aanvraag?.team);
        return aanvraag !== undefined && eigen ? { klaar: aanvraag } : nietGevonden;
      },
      async (opslag, aanvraag) => {
        const huidig = aanvraag.toewijzing?.consulent ?? null;
        if (huidig !== verzoek.van) return { weigering: new ToewijzingVeranderd() };
        const toets = toetsToewijzing(huidig, verzoek);
        if (!toets.geldig) return { weigering: new ToewijzenGeweigerd(toets.fout) };
        const consulenten = await opslag.consulentenVan([aanvraag.team]);
        if (!consulenten.some((c) => c.id === verzoek.naar)) return nietGevonden;
        await opslag.voegToewijzingToe({
          aanvraag: id,
          nummer: (aanvraag.toewijzing?.nummer ?? 0) + 1,
          consulent: verzoek.naar,
          reden: toets.reden,
          toelichting: toets.toelichting,
          actor: teamleider.id,
          tijdstip: this.nu(),
        });
        await opslag.schrijfAudit(regel(huidig === null ? 'toewijzen' : 'herverdelen'));
        return { klaar: { id, consulent: verzoek.naar } };
      },
    );
  }
}
