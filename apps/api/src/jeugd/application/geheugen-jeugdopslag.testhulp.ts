import type { AuditRegel } from '../../audit/audittrail.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { InzendingBestaatAl } from '../../inzending/inzending.js';
import {
  adresVanInzending,
  type OpgeslagenVoorkeur,
  voorkeurInHetGeheugen,
} from '../../kennisgeving/application/geheugen-voorkeur.testhulp.js';
import { BsnBestaatAl, type Herkomstsoort, type NieuwePersoon } from '../../personen/application/personenopslag.js';
import type { Jeugdbericht } from './jeugdbericht.js';
import type { Jeugddocument } from './jeugddocument.js';
import type {
  BesluitPerPostVerzonden,
  Bevoegdheidsvaststelling,
  Jeugdaanvraag,
  Jeugdeinde,
  Jeugdopslag,
  Jeugdspoor,
  Jeugdtransacties,
  LatereInstemming,
  NieuweJeugdaanvraag,
  NieuweJeugdbetrokkenheid,
} from './jeugdopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

/** De opslag van één gemeente in het geheugen, voor unittests: alles of niets, zoals een transactie. */
export class GeheugenJeugdopslag implements Jeugdtransacties {
  personen: NieuwePersoon[] = [];
  herkomsten = new Map<string, Herkomstsoort>();
  aanvragen: NieuweJeugdaanvraag[] = [];
  betrokkenheden: NieuweJeugdbetrokkenheid[] = [];
  vaststellingen: Bevoegdheidsvaststelling[] = [];
  /** Paren van ouder en kind met een blokkade. */
  blokkades: (readonly [ouder: string, jeugdige: string])[] = [];
  documenten: Jeugddocument[] = [];
  berichten: Jeugdbericht[] = [];
  /** De besluiten die per post zijn verstuurd, per aanvraag. */
  verzondenBesluiten = new Map<string, BesluitPerPostVerzonden>();
  /** De aanvragen waarvan het besluit vaststaat. */
  vastgesteld = new Set<string>();
  instemmingen: LatereInstemming[] = [];
  /** De dag waarop een aanvraag is ingetrokken. */
  ingetrokken = new Map<string, string>();
  /** Hoe een zaak anders zonder besluit eindigde. */
  einden = new Map<string, Jeugdeinde>();
  /** Aanvragen waarvan de lock bezet blijft: `vergrendelAanvraag` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  /** Een ander verzoek houdt de voorkeur van deze ouder vast. */
  voorkeurBezet = false;
  /** De genomen locks, op volgorde. */
  sloten: string[] = [];
  voorkeuren: OpgeslagenVoorkeur[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Wat er al in de audit staat bij de aanvragen, voor "Wie zag mijn gegevens". */
  sporen: Jeugdspoor[] = [];
  team: string | undefined = 'team-jeugd';
  /** De andere transactie met dezelfde sleutel is nog niet gecommit: eerst niet te vinden, wel een botsing (ADR-0046). */
  zietInzendingenPasNaBotsing = false;
  /** Een ander maakt deze persoon aan terwijl de eerste poging loopt (RG2). */
  tegelijkAangemaakt: NieuwePersoon | undefined;
  /** Loopt er een transactie? De bron wordt nooit binnen een transactie gevraagd (ADR-0043). */
  /** Voor elke aanvraag gelijk. */
  uitstel: Jeugdaanvraag['uitstel'] = [];
  aanvulling: Jeugdaanvraag['aanvulling'] = null;
  inTransactie = false;

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Jeugdopslag) => Promise<T>): Promise<T> {
    const kopie = {
      personen: [...this.personen],
      herkomsten: new Map(this.herkomsten),
      aanvragen: [...this.aanvragen],
      betrokkenheden: [...this.betrokkenheden],
      vaststellingen: [...this.vaststellingen],
      berichten: [...this.berichten],
      voorkeuren: [...this.voorkeuren],
      instemmingen: [...this.instemmingen],
      audit: [...this.audit],
    };
    this.inTransactie = true;
    try {
      return await werk(this.#opslag(gemeente));
    } catch (fout) {
      Object.assign(this, kopie);
      if (fout instanceof BsnBestaatAl && this.tegelijkAangemaakt !== undefined) {
        this.personen.push(this.tegelijkAangemaakt);
        this.tegelijkAangemaakt = undefined;
      }
      throw fout;
    } finally {
      this.inTransactie = false;
    }
  }

  #opslag(gemeente: GemeenteId): Jeugdopslag {
    const rol = (aanvraag: string, welke: string) =>
      this.betrokkenheden.find((b) => b.aanvraag === aanvraag && b.rol === welke)?.persoon ?? '';
    const heel = (a: NieuweJeugdaanvraag): Jeugdaanvraag => ({
      ...a,
      zaaknummer: zaaknummerBij(a.id),
      uitstel: this.uitstel,
      aanvulling: this.aanvulling,
      instemmingPortaalOp:
        a.instemmingPortaalOp ?? this.instemmingen.find((i) => i.aanvraag === a.id)?.tijdstip ?? null,
      jeugdige: rol(a.id, 'jeugdige'),
      aanvrager: rol(a.id, 'aanvrager'),
    });
    return {
      ...voorkeurInHetGeheugen(this.voorkeuren),
      vergrendelVoorkeur: async () => {
        if (this.voorkeurBezet) throw new MeldingBezet();
      },
      personen: {
        metBsn: async (bsn) => this.personen.filter((p) => p.bsn === bsn),
        metAchternaamEnGeboortedatum: async () => [],
        voegHerkomstToe: async (id, soort) => void this.herkomsten.set(id, soort),
        voegToe: async (persoon) => {
          const bezet = this.tegelijkAangemaakt?.bsn === persoon.bsn;
          if (bezet || this.personen.some((p) => p.bsn === persoon.bsn)) throw new BsnBestaatAl();
          this.personen.push(persoon);
        },
        bsnVan: async (persoon) => this.personen.find((p) => p.id === persoon)?.bsn ?? null,
        voornamenVan: async (persoon) => this.personen.find((p) => p.id === persoon)?.voornamen ?? null,
        wieIs: async (persoon) => {
          const p = this.personen.find((x) => x.id === persoon);
          return p ? { voornamen: p.voornamen, achternaam: p.achternaam, geboortedatum: p.geboortedatum } : null;
        },
      },
      jeugdteam: async () => this.team,
      voegAanvraagToe: async (aanvraag) => {
        if (aanvraag.inzending !== undefined && this.aanvragen.some((a) => a.inzending === aanvraag.inzending)) {
          this.zietInzendingenPasNaBotsing = false;
          throw new InzendingBestaatAl();
        }
        this.aanvragen.push(aanvraag);
        return zaaknummerBij(aanvraag.id);
      },
      aanvraagBijInzending: async (inzending) => {
        const a = this.aanvragen.find((x) => x.inzending === inzending);
        if (a === undefined || this.zietInzendingenPasNaBotsing) return undefined;
        const { zaaknummer, jeugdige, aanvrager } = heel(a);
        const emailadres = adresVanInzending(this.voorkeuren, aanvrager, a.ontvangenOp);
        const instemmingPortaal = a.instemmingPortaalOp !== null;
        return { ...a, zaaknummer, jeugdige, aanvrager, instemmingPortaal, emailadres };
      },
      voegBetrokkenheidToe: async (betrokkenheid) => void this.betrokkenheden.push(betrokkenheid),
      voegVaststellingToe: async (vaststelling) => void this.vaststellingen.push(vaststelling),
      isGeblokkeerd: async (ouder, jeugdige) => this.blokkades.some(([o, j]) => o === ouder && j === jeugdige),
      aanvraag: async (id) => this.aanvragen.filter((a) => a.id === id).map(heel)[0],
      aanvragenVan: async (aanvrager) =>
        this.aanvragen
          .map(heel)
          .filter((a) => a.aanvrager === aanvrager)
          .reverse(),
      documenten: async (aanvraag) => this.documenten.filter((d) => d.aanvraag === aanvraag),
      berichtenVan: async (persoon) => this.berichten.filter((b) => b.persoon === persoon).reverse(),
      bericht: async (id) => this.berichten.find((b) => b.id === id),
      besluitPerPost: async (aanvraag) => this.verzondenBesluiten.get(aanvraag),
      vergrendelAanvraag: async (aanvraag) => {
        if (this.bezet.has(aanvraag)) throw new MeldingBezet();
        this.sloten.push(`aanvraag:${aanvraag}`);
      },
      vergrendelBlokkade: async ({ ouder, jeugdige }) => void this.sloten.push(`blokkade:${ouder}:${jeugdige}`),
      isVastgesteld: async (aanvraag) => this.vastgesteld.has(aanvraag),
      einde: async (aanvraag) => this.einden.get(aanvraag),
      intrekking: async (aanvraag) => {
        const ingetrokkenOp = this.ingetrokken.get(aanvraag);
        return ingetrokkenOp === undefined ? undefined : { ingetrokkenOp };
      },
      voegInstemmingToe: async (instemming) => void this.instemmingen.push(instemming),
      voegBerichtToe: async (bericht) => void this.berichten.push(bericht),
      sporenBij: async (aanvragen) => this.sporen.filter((s) => aanvragen.includes(s.aanvraag)),
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
  }
}
