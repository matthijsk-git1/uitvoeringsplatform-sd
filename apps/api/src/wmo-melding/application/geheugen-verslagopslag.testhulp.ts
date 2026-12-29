import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import type { PersoonInHetKort } from '../../personen/application/personenopslag.js';
import type { Onderwerp } from '../domain/verslag.js';
import { MeldingBezet } from '../../bezet/melding-bezet.js';
import type { MeldingGegevens } from './poorten.js';
import type {
  NieuwVerslagbericht,
  GegevenReactie,
  OpgeslagenConcept,
  OpgeslagenCorrectieverzoek,
  PortaalVerslagLezer,
  Versie,
  Verslagopslag,
  Verslagtransacties,
  VerstrekteVersie,
} from './verslagopslag.js';

/**
 * Het verslag in het geheugen, met alles-of-niets per transactie. Voor de unittests van het verslag; de
 * echte transactie en de rechten (een verstrekte versie niet wijzigen) zitten in de integratietest.
 *
 * De lock op de melding (ADR-0033): `vergrendelMelding` wacht tot geen andere transactie de melding
 * vasthoudt, en houdt hem dan vast tot het einde van de eigen transactie. Wie schrijft zonder die lock,
 * krijgt een fout. Zo valt een vergeten lock op in een unittest.
 */
/** Het `bijgewerkt` van een concept dat `zetConcept` klaarzet. */
export const CONCEPT_BIJGEWERKT = '2026-10-19T12:00:00.000Z';

export class GeheugenVerslagopslag implements Verslagtransacties, PortaalVerslagLezer {
  meldingen: MeldingGegevens[] = [];
  /** Melding naar persoon met de rol cliënt. */
  cliënten = new Map<string, string>();
  /** Persoon naar naam en geboortedatum (R-052). */
  personen = new Map<string, PersoonInHetKort>();
  instemmingen = new Set<string>();
  verslagen = new Map<string, string>();
  concepten = new Map<string, OpgeslagenConcept>();
  versies = new Map<string, VerstrekteVersie[]>();
  /** Per verslag en versie de reacties, in volgorde; de laatste telt. */
  reacties: { verslag: string; versie: number; persoon: string; reactie: GegevenReactie }[] = [];
  correctieverzoeken: OpgeslagenCorrectieverzoek[] = [];
  /** De berichten bij verstrekte versies (R-021). */
  berichten: NieuwVerslagbericht[] = [];
  /** De taken `correctieverzoek`; de eigenaar wordt afgeleid, dus die staat hier niet. */
  taken: { melding: string; correctieverzoek: string; afgehandeld: { door: string; tijdstip: string } | null }[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Meldingen waarvan de lock bezet blijft: `vergrendelMelding` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  /** Per melding de transactie die de lock heeft: een belofte die vrijkomt aan het einde ervan. */
  readonly #locks = new Map<string, Promise<void>>();

  #momentopname() {
    return {
      verslagen: new Map(this.verslagen),
      concepten: new Map(this.concepten),
      versies: new Map([...this.versies].map(([k, v]) => [k, [...v]])),
      reacties: [...this.reacties],
      correctieverzoeken: [...this.correctieverzoeken],
      berichten: [...this.berichten],
      taken: [...this.taken],
      audit: [...this.audit],
    };
  }

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Verslagopslag) => Promise<T>): Promise<T> {
    let kopie = this.#momentopname();
    const vast = new Set<string>();
    let geefVrij = (): void => undefined;
    const klaar = new Promise<void>((los) => {
      geefVrij = los;
    });
    const eisLock = (melding: string | undefined): void => {
      if (melding === undefined || !vast.has(melding)) {
        throw new Error(`schrijven zonder lock op de melding (ADR-0033): ${String(melding)}`);
      }
    };
    const meldingVan = (verslag: string) => [...this.verslagen].find(([, v]) => v === verslag)?.[0];

    const opslag: Verslagopslag = {
      haalMelding: async (id) => this.meldingen.find((m) => m.id === id),
      wieIsCliënt: async (melding) => this.personen.get(this.cliënten.get(melding) ?? '') ?? null,
      termijnfeiten: async (melding) => ({
        eersteVerstrekking: this.versies.get(this.verslagen.get(melding) ?? '')?.[0]?.verstrektOp ?? null,
        aanvraagdatum: this.meldingen.find((m) => m.id === melding)?.aanvraagdatum ?? null,
        signaalgrenzen: [],
      }),
      vergrendelMelding: async (id) => {
        // Zoals de echte opslag na lock_timeout (ADR-0033, aanvulling 2026-11-14).
        if (this.bezet.has(id)) throw new MeldingBezet();
        if (!vast.has(id)) {
          for (let ander = this.#locks.get(id); ander !== undefined; ander = this.#locks.get(id)) await ander;
          this.#locks.set(id, klaar);
          // De lock is de eerste stap: wat hierna terug moet, begint nu.
          if (vast.size === 0) kopie = this.#momentopname();
          vast.add(id);
        }
        return this.meldingen.find((m) => m.id === id);
      },
      verslagVan: async (melding) => this.verslagen.get(melding),
      maakVerslag: async (nieuwId, melding) => {
        eisLock(melding);
        if (!this.verslagen.has(melding)) this.verslagen.set(melding, nieuwId);
        return this.verslagen.get(melding) ?? nieuwId;
      },
      concept: async (verslag) => this.concepten.get(verslag),
      bewaarConcept: async (verslag, bijgewerkt, bijgewerktDoor, onderwerpen) => {
        eisLock(meldingVan(verslag));
        this.concepten.set(verslag, {
          verslag,
          conceptversie: (this.concepten.get(verslag)?.conceptversie ?? 0) + 1,
          bijgewerkt,
          bijgewerktDoor,
          onderwerpen,
        });
      },
      versies: async (verslag) =>
        (this.versies.get(verslag) ?? []).map(({ versie, verstrektOp, verstrektAan }) => ({
          versie,
          verstrektOp,
          verstrektAan,
        })),
      cliëntVan: async (melding) => this.cliënten.get(melding),
      laatsteReactie: async (verslag, versie) =>
        this.reacties.filter((r) => r.verslag === verslag && r.versie === versie).at(-1)?.reactie,
      voegReactieToe: async (verslag, versie, persoon, reactie) => {
        eisLock(meldingVan(verslag));
        this.reacties.push({ verslag, versie, persoon, reactie });
      },
      heeftInstemming: async (persoon) => this.instemmingen.has(persoon),
      voegVersieToe: async (verslag: string, versie: Versie, _door: string, onderwerpen: readonly Onderwerp[]) => {
        eisLock(meldingVan(verslag));
        this.versies.set(verslag, [...(this.versies.get(verslag) ?? []), { ...versie, onderwerpen }]);
      },
      voegVerslagberichtToe: async (bericht) => {
        eisLock(bericht.melding);
        // Zoals de unieke index in de database: één bericht per versie, en de versie moet bestaan (foreign key).
        if (this.berichten.some((b) => b.verslag === bericht.verslag && b.versie === bericht.versie)) {
          throw new Error('al een bericht bij deze versie (unique in de database)');
        }
        if (!(this.versies.get(bericht.verslag) ?? []).some((v) => v.versie === bericht.versie)) {
          throw new Error('geen versie bij dit bericht (foreign key in de database)');
        }
        this.berichten.push(bericht);
      },
      onderwerpenVan: async (verslag, versie) => [
        ...((this.versies.get(verslag) ?? []).find((v) => v.versie === versie)?.onderwerpen ?? []),
      ],
      correctieverzoeken: async (verslag) => this.correctieverzoeken.filter((v) => v.verslag === verslag),
      correctieverzoek: async (id) => this.correctieverzoeken.find((v) => v.id === id),
      correctieverzoekBijInzending: async (inzending) => this.correctieverzoeken.find((v) => v.inzending === inzending),
      voegCorrectieverzoekToe: async (verzoek) => {
        eisLock(meldingVan(verzoek.verslag));
        this.correctieverzoeken.push({ ...verzoek, afhandeling: null });
      },
      voegCorrectietaakToe: async (melding, correctieverzoek) => {
        eisLock(melding);
        this.taken.push({ melding, correctieverzoek, afgehandeld: null });
      },
      handelCorrectieverzoekAf: async (correctieverzoek, verslag, afhandeling) => {
        eisLock(meldingVan(verslag));
        if (this.correctieverzoeken.find((v) => v.id === correctieverzoek)?.afhandeling) {
          throw new Error('al afgehandeld (unique in de database)');
        }
        this.correctieverzoeken = this.correctieverzoeken.map((v) =>
          v.id === correctieverzoek ? { ...v, afhandeling } : v,
        );
        this.taken = this.taken.map((t) =>
          t.correctieverzoek === correctieverzoek
            ? { ...t, afgehandeld: { door: afhandeling.door, tijdstip: afhandeling.tijdstip } }
            : t,
        );
      },
      schrijfAudit: async (regel) => void this.audit.push({ gemeente, regel }),
    };
    try {
      return await werk(opslag);
    } catch (fout) {
      Object.assign(this, kopie);
      throw fout;
    } finally {
      for (const melding of vast) this.#locks.delete(melding);
      geefVrij();
    }
  }

  async laatsteVersie(_gemeente: GemeenteId, melding: string) {
    const verslag = this.verslagen.get(melding);
    if (verslag === undefined) return undefined;
    return { verslag, versie: (this.versies.get(verslag) ?? []).at(-1) };
  }

  async laatsteReactieOp(_gemeente: GemeenteId, verslag: string, versie: number) {
    return this.reacties.filter((r) => r.verslag === verslag && r.versie === versie).at(-1)?.reactie;
  }

  async correctieverzoekenVan(_gemeente: GemeenteId, verslag: string) {
    return this.correctieverzoeken.filter((v) => v.verslag === verslag);
  }

  /** Het `bijgewerkt` van het concept zoals de consulent het nu ziet (besluit B5, #257); null zonder concept. */
  bijgewerktVan(melding: string): string | null {
    const verslag = this.verslagen.get(melding);
    return (verslag === undefined ? undefined : this.concepten.get(verslag)?.bijgewerkt) ?? null;
  }

  /** Een concept met deze onderwerpen klaarzetten, zoals de consulent het opsloeg. */
  zetConcept(melding: string, verslag: string, onderwerpen: readonly Onderwerp[], door = 'C-15'): void {
    this.verslagen.set(melding, verslag);
    this.concepten.set(verslag, {
      verslag,
      conceptversie: 1,
      bijgewerkt: CONCEPT_BIJGEWERKT,
      bijgewerktDoor: door,
      onderwerpen,
    });
  }
}
