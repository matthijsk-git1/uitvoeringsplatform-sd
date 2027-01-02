import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { InzendingBestaatAl } from '../../inzending/inzending.js';
import { dagInNederland } from '../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { BsnBestaatAl, type Herkomstsoort, type NieuwePersoon } from '../../personen/application/personenopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';
import type { Auditspoor } from '../../raadplegingen/domain/raadpleging.js';
import type { Aanvulverzoek } from '../domain/aanvulling.js';
import type { PeriodeVanPersonen } from '../domain/draagkrachtperiode.js';
import type { Inkomensfeit } from '../domain/inkomensfeit.js';
import type { Parameterrij } from '../domain/parameters.js';
import type { Rekeningnummer } from '../domain/rekeningnummer.js';
import type { Inkomensbericht, NieuwInkomensbericht } from './inkomensbericht.js';
import type {
  BekendgemaaktBesluit,
  Inkomensaanvraag,
  Inkomensdocument,
  Inkomensopslag,
  Inkomenstransacties,
  NieuweInkomensaanvraag,
  Vastlegging,
} from './inkomensopslag.js';

/** De vermogensgrens van B-076 voor de eerste helft van 2027. */
export const VERMOGENSGRENS_2027: Parameterrij = {
  id: '1',
  naam: 'vermogensgrens alleenstaande',
  waarde: 826_500,
  vervalt: false,
  geldtVan: kalenderdatum('2027-01-01'),
  geldtTotEnMet: kalenderdatum('2027-06-30'),
  bron: 'B-076',
  geregistreerdOp: new Date('2026-12-26T12:00:00Z'),
};

/** En die voor een stel. */
export const VERMOGENSGRENS_STEL_2027: Parameterrij = {
  ...VERMOGENSGRENS_2027,
  id: '2',
  naam: 'vermogensgrens gehuwden',
  waarde: 1_653_000,
};

/** De opslag van één gemeente in het geheugen, voor unittests: alles of niets, zoals een transactie. */
export class GeheugenInkomensopslag implements Inkomenstransacties {
  personen: NieuwePersoon[] = [];
  herkomsten = new Map<string, Herkomstsoort>();
  aanvragen: NieuweInkomensaanvraag[] = [];
  /** De rollen in een team van Inkomen, per medewerker. */
  teamrollen: Record<string, readonly string[]> = {};
  feiten: { vastlegging: Vastlegging; feit: Inkomensfeit }[] = [];
  rekeningen: { vastlegging: Vastlegging; volgnummer: number; nummer: Rekeningnummer }[] = [];
  documenten: (Inkomensdocument & { readonly inzending?: string | undefined })[] = [];
  berichten: NieuwInkomensbericht[] = [];
  /** Waar de consulent om vroeg; wat hij zelf vastlegde staat niet in dit geheugen. */
  aanvulverzoeken = new Map<string, Aanvulverzoek>();
  /** Later alsnog ingestemd: de aanvraag en het tijdstip. */
  instemmingen = new Map<string, string>();
  /** De bekendgemaakte besluiten per aanvraag. */
  besluiten = new Map<string, readonly BekendgemaaktBesluit[]>();
  /** Vastgesteld, en nog niet bekendgemaakt. */
  vastgesteld = new Set<string>();
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** De auditregels over de aanvragen van een persoon; hoe de database ze vindt, toetst raadplegingen.integratie.test.ts. */
  sporen = new Map<string, readonly Auditspoor[]>();
  team: string | undefined = 'team-inkomen';
  normen: readonly Parameterrij[] = [VERMOGENSGRENS_2027, VERMOGENSGRENS_STEL_2027];
  /** Van wie al een draagkracht vaststaat (R-099). */
  perioden: readonly PeriodeVanPersonen[] = [];
  /** Een ander verzoek houdt een lock te lang vast. */
  bezet = false;
  /** De andere transactie met dezelfde sleutel is nog niet gecommit: eerst niet te vinden, wel een botsing (ADR-0046). */
  zietInzendingenPasNaBotsing = false;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Inkomensopslag) => Promise<T>): Promise<T> {
    const kopie = {
      personen: [...this.personen],
      herkomsten: new Map(this.herkomsten),
      aanvragen: [...this.aanvragen],
      feiten: [...this.feiten],
      rekeningen: [...this.rekeningen],
      documenten: [...this.documenten],
      berichten: [...this.berichten],
      instemmingen: new Map(this.instemmingen),
      audit: [...this.audit],
    };
    try {
      return await werk(this.#opslag(gemeente));
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    }
  }

  #opslag(gemeente: GemeenteId): Inkomensopslag {
    const sloten = new Set<string>();
    const heel = ({
      id,
      team,
      ontvangenOp,
      datumVanOntvangst,
      persoon,
      partner,
      buitenDeRoute,
      instemmingPortaalOp,
      weg,
      kantoor,
    }: NieuweInkomensaanvraag): Inkomensaanvraag => ({
      id,
      team,
      ontvangenOp,
      datumVanOntvangst,
      persoon,
      partner: partner?.persoon ?? null,
      buitenDeRoute,
      instemmingPortaalOp: instemmingPortaalOp ?? this.instemmingen.get(id) ?? null,
      weg,
      kantoor,
      zaaknummer: zaaknummerBij(id),
    });
    const metPersoon = (bericht: NieuwInkomensbericht): Inkomensbericht => ({
      ...bericht,
      persoon: this.aanvragen.find((a) => a.id === bericht.aanvraag)?.persoon ?? '',
    });
    return {
      personen: {
        metBsn: async (bsn) => this.personen.filter((p) => p.bsn === bsn),
        metAchternaamEnGeboortedatum: async () => [],
        voegHerkomstToe: async (id, soort) => void this.herkomsten.set(id, soort),
        voegToe: async (persoon) => {
          if (this.personen.some((p) => p.bsn === persoon.bsn)) throw new BsnBestaatAl();
          this.personen.push(persoon);
        },
        bsnVan: async (persoon) => this.personen.find((p) => p.id === persoon)?.bsn ?? null,
        voornamenVan: async (persoon) => this.personen.find((p) => p.id === persoon)?.voornamen ?? null,
        wieIs: async (persoon) => this.personen.find((p) => p.id === persoon) ?? null,
      },
      inkomensteam: async () => this.team,
      rollenBijInkomen: async (medewerker) => this.teamrollen[medewerker] ?? [],
      parameters: async () => this.normen,
      draagkrachtperioden: async (personen) =>
        this.perioden.filter((p) => p.personen.some((persoon) => personen.includes(persoon))),
      voegAanvraagToe: async (aanvraag) => {
        if (this.bezet) throw new MeldingBezet();
        if (aanvraag.inzending !== undefined && this.aanvragen.some((a) => a.inzending === aanvraag.inzending)) {
          this.zietInzendingenPasNaBotsing = false;
          throw new InzendingBestaatAl();
        }
        this.aanvragen.push(aanvraag);
        return zaaknummerBij(aanvraag.id);
      },
      voegFeitenToe: async (vastlegging, feiten) =>
        void this.feiten.push(...feiten.map((feit) => ({ vastlegging, feit }))),
      voegRekeningnummerToe: async (vastlegging, volgnummer, nummer) =>
        void this.rekeningen.push({ vastlegging, volgnummer, nummer }),
      aanvraagBijInzending: async (inzending) =>
        this.zietInzendingenPasNaBotsing
          ? undefined
          : this.aanvragen.filter((a) => a.inzending === inzending).map(heel)[0],
      aanvraag: async (id) => this.aanvragen.filter((a) => a.id === id).map(heel)[0],
      aanvragenVan: async (persoon) =>
        this.aanvragen
          .filter((a) => a.persoon === persoon)
          .map(heel)
          .reverse(),
      vergrendelAanvraag: async (aanvraag) => {
        if (this.bezet) throw new MeldingBezet();
        sloten.add(aanvraag);
      },
      voegInstemmingToe: async (aanvraag, tijdstip) => {
        if (!sloten.has(aanvraag)) throw new Error(`schrijven zonder lock op ${aanvraag}`);
        this.instemmingen.set(aanvraag, tijdstip);
      },
      heeftBesluit: async (aanvraag) => this.vastgesteld.has(aanvraag) || this.besluiten.has(aanvraag),
      bekendgemaakteBesluiten: async (ids) => new Map([...this.besluiten].filter(([id]) => ids.includes(id))),
      feiten: async (aanvraag) =>
        this.feiten
          .filter((f) => f.vastlegging.aanvraag === aanvraag)
          .map(({ feit, vastlegging: { herkomst, op } }) => ({ ...feit, herkomst, vastgelegdOp: op })),
      rekeningnummers: async (aanvraag) =>
        this.rekeningen.filter((r) => r.vastlegging.aanvraag === aanvraag).map((r) => r.nummer),
      voegDocumentToe: async (document) => {
        if (this.bezet) throw new MeldingBezet();
        if (!sloten.has(document.aanvraag)) throw new Error(`schrijven zonder lock op ${document.aanvraag}`);
        if (document.inzending !== undefined && this.documenten.some((d) => d.inzending === document.inzending)) {
          this.zietInzendingenPasNaBotsing = false;
          throw new InzendingBestaatAl();
        }
        this.documenten.push(document);
      },
      documenten: async (aanvraag) => this.documenten.filter((d) => d.aanvraag === aanvraag),
      documentBijInzending: async (inzending) =>
        this.zietInzendingenPasNaBotsing ? undefined : this.documenten.find((d) => d.inzending === inzending),
      aanvullingen: async (ids) =>
        new Map(
          [...this.aanvulverzoeken]
            .filter(([aanvraag]) => ids.includes(aanvraag))
            .map(([aanvraag, verzoek]) => [
              aanvraag,
              {
                verzoek,
                ontvangen: [
                  ...this.documenten
                    .filter((d) => d.aanvraag === aanvraag)
                    .map((d) => ({
                      soort: d.soort,
                      ontvangenOp: dagInNederland(d.toegevoegdOp),
                      vastgelegdOp: d.toegevoegdOp,
                    })),
                  ...this.feiten
                    .filter((f) => f.vastlegging.aanvraag === aanvraag && f.feit.soort === 'toestemming partner')
                    .map(({ feit, vastlegging }) => ({
                      soort: 'toestemming partner' as const,
                      ontvangenOp: feit.bekendOp,
                      vastgelegdOp: vastlegging.op,
                    })),
                ],
              },
            ]),
        ),
      voegBerichtToe: async (bericht) => void this.berichten.push(bericht),
      bericht: async (id) => this.berichten.filter((b) => b.id === id).map(metPersoon)[0],
      berichtenVan: async (persoon) =>
        this.berichten
          .map(metPersoon)
          .filter((b) => b.persoon === persoon)
          .reverse(),
      sporenVan: async (persoon) => this.sporen.get(persoon) ?? [],
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
  }
}
