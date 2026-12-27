import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { InzendingBestaatAl } from '../../inzending/inzending.js';
import {
  adresVanInzending,
  type OpgeslagenVoorkeur,
  voorkeurInHetGeheugen,
} from '../../kennisgeving/application/geheugen-voorkeur.testhulp.js';
import { BsnBestaatAl, type Herkomstsoort, type NieuwePersoon } from '../../personen/application/personenopslag.js';
import type { BestaandePersoon, Bsn } from '../../personen/domain/koppelen.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import {
  type Contactmoment,
  ContactmomentTegelijkGeregistreerd,
  type NieuwBericht,
  type NieuweBetrokkenheid,
  type NieuweMelding,
  type NieuweTaak,
  type Transacties,
  type Zaakopslag,
} from './zaakopslag.js';
import { zaaknummerBij } from '../../testhulp/zaaknummer.testhulp.js';

/** Een melding zoals hij in de geheugenopslag staat. */
export interface OpgeslagenMelding extends NieuweMelding {
  readonly status: string;
}

/**
 * Zaakopslag in het geheugen, per gemeente, met alles-of-niets per transactie. Voor de unittests van
 * koppelen en melden; de echte transactie zit in de integratietest van de adapter.
 */
export class GeheugenZaakopslag implements Transacties {
  herkomsten = new Map<string, Herkomstsoort>();
  personen: NieuwePersoon[] = [];
  betrokkenheden: NieuweBetrokkenheid[] = [];
  taken: NieuweTaak[] = [];
  meldingen: OpgeslagenMelding[] = [];
  instemmingen: { persoon: string; tijdstip: string }[] = [];
  contactmomenten: Contactmoment[] = [];
  berichten: NieuwBericht[] = [];
  /** Contactmoment naar de melding die het achteraf bleek. */
  contactmomentmeldingen = new Map<string, { melding: string; door: string; tijdstip: string }>();
  /**
   * Een andere transactie registreert dit contactmoment tegelijk (ADR-0033). Deze transactie ziet het niet bij
   * het lezen, maar botst bij het schrijven. Na deze transactie staat het in `contactmomentmeldingen`.
   */
  tegelijkGeregistreerd = new Map<string, { melding: string; door: string; tijdstip: string }>();
  voorkeuren: OpgeslagenVoorkeur[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /**
   * Een andere transactie houdt een lock te lang vast (ADR-0033, aanvulling 2026-11-14): elke schrijvende stap behalve
   * de auditregel geeft dan `MeldingBezet`, zoals de adapter bij `55P03`. De auditregel neemt geen lock.
   */
  bezet = false;
  /**
   * De andere transactie met dezelfde sleutel is nog niet gecommit (ADR-0046): deze transactie vindt haar melding niet en botst
   * bij het schrijven. Daarna ziet een volgende haar wel.
   */
  zietInzendingenPasNaBotsing = false;
  /** Of de gemeente melden namens een ander aanzette (R-007). Standaard zoals Vlietdorp. */
  namensEenAnder = true;
  ontvangendTeam = 'standaard';

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Zaakopslag) => Promise<T>): Promise<T> {
    const kopie = {
      herkomsten: new Map(this.herkomsten),
      personen: [...this.personen],
      betrokkenheden: [...this.betrokkenheden],
      taken: [...this.taken],
      meldingen: [...this.meldingen],
      instemmingen: [...this.instemmingen],
      contactmomenten: [...this.contactmomenten],
      berichten: [...this.berichten],
      voorkeuren: [...this.voorkeuren],
      contactmomentmeldingen: new Map(this.contactmomentmeldingen),
      audit: [...this.audit],
    };
    const wachtOpLock = (): void => {
      if (this.bezet) throw new MeldingBezet();
    };
    const opslag: Zaakopslag = {
      ...voorkeurInHetGeheugen(this.voorkeuren),
      personen: {
        metBsn: async (bsn: Bsn) => this.personen.filter((p) => p.bsn === bsn).map(alsBestaand),
        metAchternaamEnGeboortedatum: async (achternaam, geboortedatum) =>
          this.personen
            .filter((p) => p.achternaam === achternaam && p.geboortedatum === geboortedatum)
            .map(alsBestaand),
        voegHerkomstToe: async (id, soort) => void this.herkomsten.set(id, soort),
        voegToe: async (persoon) => {
          wachtOpLock();
          if (persoon.bsn !== null && this.personen.some((p) => p.bsn === persoon.bsn)) throw new BsnBestaatAl();
          this.personen.push(persoon);
        },
        bsnVan: async (persoon) => this.personen.find((p) => p.id === persoon)?.bsn ?? null,
        voornamenVan: async (persoon) => this.personen.find((p) => p.id === persoon)?.voornamen ?? null,
        wieIs: async (persoon) => {
          const p = this.personen.find((x) => x.id === persoon);
          return p ? { voornamen: p.voornamen, achternaam: p.achternaam, geboortedatum: p.geboortedatum } : null;
        },
      },
      voegBetrokkenheidToe: async (betrokkenheid) => {
        const dubbeleCliënt =
          betrokkenheid.rol === 'cliënt' &&
          this.betrokkenheden.some((b) => b.melding === betrokkenheid.melding && b.rol === 'cliënt');
        if (dubbeleCliënt) throw new Error('betrokkenheid_een_client');
        this.betrokkenheden.push(betrokkenheid);
      },
      voegTaakToe: async (taak) => void this.taken.push(taak),
      voegMeldingToe: async (melding) => {
        wachtOpLock();
        if (melding.inzending !== undefined && this.meldingen.some((m) => m.inzending === melding.inzending)) {
          this.zietInzendingenPasNaBotsing = false;
          throw new InzendingBestaatAl();
        }
        this.meldingen.push({ ...melding, status: 'nieuw' });
        return zaaknummerBij(melding.id);
      },
      meldingBijInzending: async (inzending) => {
        const m = this.meldingen.find((x) => x.inzending === inzending);
        if (m === undefined || this.zietInzendingenPasNaBotsing) return undefined;
        const cliënt = this.betrokkenheden.find((b) => b.melding === m.id && b.rol === 'cliënt')?.persoon ?? '';
        const instemmingPortaal = this.instemmingen.some((i) => i.persoon === cliënt && i.tijdstip === m.ontvangenOp);
        const emailadres = adresVanInzending(this.voorkeuren, cliënt, m.ontvangenOp);
        return {
          id: m.id,
          zaaknummer: zaaknummerBij(m.id),
          cliënt,
          meldingsdatum: m.meldingsdatum,
          hulpvraag: m.hulpvraag,
          instemmingPortaal,
          emailadres,
        };
      },
      voegInstemmingToe: async (persoon, tijdstip) => void this.instemmingen.push({ persoon, tijdstip }),
      heeftInstemming: async (persoon) => this.instemmingen.some((i) => i.persoon === persoon),
      magNamensEenAnder: async () => this.namensEenAnder,
      ontvangendTeam: async () => this.ontvangendTeam,
      voegBerichtToe: async (bericht) => void this.berichten.push(bericht),
      voegContactmomentToe: async (k) => {
        wachtOpLock();
        this.contactmomenten.push(k);
      },
      contactmoment: async (id) => {
        const k = this.contactmomenten.find((c) => c.id === id);
        return k && { ...k, melding: this.contactmomentmeldingen.get(id)?.melding ?? null };
      },
      registreerAlsMelding: async (contactmoment, melding, door, tijdstip) => {
        wachtOpLock();
        const bezet = this.contactmomentmeldingen.has(contactmoment) || this.tegelijkGeregistreerd.has(contactmoment);
        // Zoals de adapter: de unieke sleutel gaat af en wordt deze fout.
        if (bezet) throw new ContactmomentTegelijkGeregistreerd();
        this.contactmomentmeldingen.set(contactmoment, { melding, door, tijdstip });
      },
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
    try {
      return await werk(opslag);
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    } finally {
      // De andere transactie is nu gecommit: een volgende transactie ziet haar wel.
      for (const [contactmoment, registratie] of this.tegelijkGeregistreerd) {
        this.contactmomentmeldingen.set(contactmoment, registratie);
      }
      this.tegelijkGeregistreerd.clear();
    }
  }

  /** Alles wat de use case schreef, als tekst: om te toetsen dat er geen BSN in staat. */
  auditAlsTekst(): string {
    return JSON.stringify(this.audit) + JSON.stringify(this.taken) + JSON.stringify([...this.herkomsten]);
  }
}

const alsBestaand = (p: NieuwePersoon): BestaandePersoon => ({
  id: p.id,
  bsn: p.bsn,
  achternaam: p.achternaam,
  geboortedatum: p.geboortedatum,
});

/** Opeenvolgende ID's met een voorvoegsel, zodat tests ze kunnen noemen. */
export function volgnummers(...namen: string[]): () => string {
  let i = 0;
  return () => namen[i++] ?? `ID-${i}`;
}
