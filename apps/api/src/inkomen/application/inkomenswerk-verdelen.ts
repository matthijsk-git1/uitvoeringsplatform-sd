import type { Doel } from '../../autorisatie/domain/doel.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { zakenZonderEmail } from '../../kennisgeving/domain/kennisgeving.js';
import { opNaamDanId } from '../../volgorde.js';
import type { Zaakverwijzing } from '../../zaakverwijzing.js';
import { type Aanvulling, type Beslissing, beslissingOver } from '../domain/aanvulling.js';
import { type Inkomensstand, opBeslisdatum, standVan, toetsToewijzing, type Toewijsfout } from '../domain/toewijzen.js';
import { InkomensaanvraagNietGevonden } from './aanvrager.js';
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
  readonly stand: Inkomensstand;
  /** Intern ID van de inkomensconsulent, of null. */
  readonly consulent: string | null;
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
  aanvraag: ['id', 'zaaknummer', 'datumVanOntvangst', 'beslissing', 'stand', 'consulent'],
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

function regelVan(
  { id, zaaknummer, datumVanOntvangst, toewijzing }: AanvraagMetToewijzing,
  aanvulling: Aanvulling | undefined,
  vandaag: Kalenderdatum,
): InkomensteamRegel {
  return {
    id,
    zaaknummer,
    datumVanOntvangst,
    beslissing: beslissingOver(datumVanOntvangst, aanvulling, vandaag),
    stand: standVan(toewijzing),
    consulent: toewijzing?.consulent ?? null,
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
      const uit = teams.map(({ id, naam }): InkomensteamMetWerk => ({
        id,
        naam,
        consulenten: consulenten.filter((c) => c.team === id).map((c) => ({ id: c.id, naam: c.naam })),
        aanvragen: aanvragen
          .filter((a) => a.team === id)
          .map((a) => regelVan(a, aanvullingen.get(a.id), vandaag))
          .sort(opBeslisdatum),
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
