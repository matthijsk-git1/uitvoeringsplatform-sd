import type { AuditRegel } from '../../audit/audittrail.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { MeldingBezet } from '../../wmo-melding/application/melding-bezet.js';
import type {
  NieuwAanvraagbericht,
  NieuwBeschikkingbericht,
  VerstrektVerslag,
} from '../../wmo-melding/application/meldingpoort.js';
import type { MeldingGegevens } from '../../wmo-melding/application/poorten.js';
import type { Voorziening } from '../domain/aanvraag.js';
import { type Toetsinstelling } from '../domain/conceptbeschikking.js';
import type { OpgeslagenAanvraag } from './aanvraagopslag.js';
import type {
  Aanbieding,
  Beschikkingopslag,
  Beschikkingtransacties,
  Conceptversie,
  Instelling,
  Toets,
  VastgesteldeBeschikking,
} from './beschikkingopslag.js';

/**
 * De aanvraag in het geheugen, met alles-of-niets per transactie. Voor de unittests; de echte transactie, de unieke
 * sleutel en de rechten zitten in de integratietest.
 *
 * De lock op de melding (ADR-0033): `vergrendelMelding` wacht tot geen andere transactie de melding vasthoudt, en
 * houdt hem dan vast tot het einde van de eigen transactie. Wie schrijft zonder die lock, krijgt een fout. Zo valt
 * een vergeten lock op in een unittest (LES-0015).
 */
export class GeheugenAanvraagopslag implements Beschikkingtransacties {
  meldingen: (MeldingGegevens & { readonly eersteVerstrekking: string | null })[] = [];
  /** Melding naar persoon met de rol cliënt. */
  cliënten = new Map<string, string>();
  instemmingen = new Set<string>();
  voorzieningen: Voorziening[] = [
    { id: 'hulp-bij-het-huishouden', naam: 'hulp bij het huishouden' },
    { id: 'begeleiding', naam: 'begeleiding' },
  ];
  aanvragen: OpgeslagenAanvraag[] = [];
  /** De instelling van de gemeente; undefined als ze niet is ingesteld. Standaard zoals Vlietdorp. */
  instelling: Instelling | undefined = {
    toets: 'altijd' satisfies Toetsinstelling,
    functie: 'teammanager Wmo',
    mandaatbesluit: 'Mandaatbesluit Vlietdorp 2026 (synthetisch)',
  };
  /** Per aanvraag: de versies van het concept, de aanbiedingen en de toetsen. Alleen toevoegen. */
  versies: (Conceptversie & { readonly aanvraag: string })[] = [];
  aanbiedingen: (Aanbieding & { readonly aanvraag: string })[] = [];
  toetsen: (Toets & { readonly aanvraag: string })[] = [];
  beschikkingen: (VastgesteldeBeschikking & { readonly aanvraag: string })[] = [];
  /** Melding naar de laatst verstrekte versie van het verslag. */
  verslagen = new Map<string, VerstrektVerslag>();
  berichten: (NieuwAanvraagbericht | NieuwBeschikkingbericht)[] = [];
  audit: { gemeente: GemeenteId; regel: AuditRegel }[] = [];
  /** Meldingen waarvan de lock bezet blijft: `vergrendelMelding` geeft dan `MeldingBezet`. */
  bezet = new Set<string>();
  readonly #locks = new Map<string, Promise<void>>();

  async binnen<T>(gemeente: GemeenteId, werk: (opslag: Beschikkingopslag) => Promise<T>): Promise<T> {
    const momentopname = () => ({
      aanvragen: [...this.aanvragen],
      versies: [...this.versies],
      aanbiedingen: [...this.aanbiedingen],
      toetsen: [...this.toetsen],
      beschikkingen: [...this.beschikkingen],
      meldingen: [...this.meldingen],
      berichten: [...this.berichten],
      audit: [...this.audit],
    });
    let kopie = momentopname();
    const vast = new Set<string>();
    let geefVrij = (): void => undefined;
    const klaar = new Promise<void>((los) => {
      geefVrij = los;
    });
    const eisLock = (melding: string): void => {
      if (!vast.has(melding)) throw new Error(`schrijven zonder lock op de melding (ADR-0033): ${melding}`);
    };

    const opslag: Beschikkingopslag = {
      vergrendelMelding: async (id) => {
        // Zoals de echte opslag na lock_timeout (ADR-0033, aanvulling 2026-11-14).
        if (this.bezet.has(id)) throw new MeldingBezet();
        if (!vast.has(id)) {
          for (let ander = this.#locks.get(id); ander !== undefined; ander = this.#locks.get(id)) await ander;
          this.#locks.set(id, klaar);
          // De lock is de eerste stap: wat hierna terug moet, begint nu.
          if (vast.size === 0) kopie = momentopname();
          vast.add(id);
        }
        return this.meldingen.find((m) => m.id === id);
      },
      cliëntVan: async (melding) => this.cliënten.get(melding),
      heeftInstemming: async (persoon) => this.instemmingen.has(persoon),
      voorziening: async (id) => this.voorzieningen.find((v) => v.id === id),
      aanvraagBij: async (melding) => this.aanvragen.find((a) => a.melding === melding),
      voegAanvraagToe: async (aanvraag) => {
        eisLock(aanvraag.melding);
        // Zoals de unieke sleutel in de database: één aanvraag per melding (PL2).
        if (this.aanvragen.some((a) => a.melding === aanvraag.melding)) {
          throw new Error('al een aanvraag bij deze melding (unique in de database)');
        }
        this.aanvragen.push(aanvraag);
      },
      voegAanvraagberichtToe: async (bericht) => {
        eisLock(bericht.melding);
        this.berichten.push(bericht);
      },
      laatsteVerstrekteVersie: async (melding) => this.verslagen.get(melding),
      aanvraag: async (id) => this.aanvragen.find((a) => a.id === id),
      voorzieningen: async () => [...this.voorzieningen].sort((a, b) => a.naam.localeCompare(b.naam, 'nl')),
      instelling: async () => this.instelling,
      conceptversies: async (aanvraag) =>
        this.versies.filter((v) => v.aanvraag === aanvraag).sort((a, b) => a.volgnummer - b.volgnummer),
      aanbiedingen: async (aanvraag) => this.aanbiedingen.filter((a) => a.aanvraag === aanvraag),
      toetsen: async (aanvraag) => this.toetsen.filter((t) => t.aanvraag === aanvraag),
      isBekendgemaakt: async (aanvraag) => this.beschikkingen.some((b) => b.aanvraag === aanvraag),
      bekendmaking: async (aanvraag) => {
        const b = this.beschikkingen.find((x) => x.aanvraag === aanvraag);
        return b && { dagtekening: b.dagtekening, bekendgemaaktOp: b.bekendgemaaktOp };
      },
      aangebodenAanvragen: async () =>
        this.aanvragen.flatMap((a) => {
          const laatste = this.versies
            .filter((v) => v.aanvraag === a.id)
            .sort((x, y) => x.volgnummer - y.volgnummer)
            .at(-1);
          const aangeboden =
            laatste && this.aanbiedingen.some((b) => b.aanvraag === a.id && b.volgnummer === laatste.volgnummer);
          if (laatste === undefined || !aangeboden || this.beschikkingen.some((b) => b.aanvraag === a.id)) {
            return [];
          }
          const toets = this.toetsen.find((t) => t.aanvraag === a.id && t.volgnummer === laatste.volgnummer);
          return [
            {
              aanvraag: a.id,
              melding: a.melding,
              voorziening: a.voorziening.naam,
              aanvraagdatum: a.aanvraagdatum,
              uitkomst: toets?.uitkomst ?? null,
            },
          ];
        }),
      voegConceptversieToe: async (melding, aanvraag, versie) => {
        eisLock(melding);
        // Zoals de primaire sleutel in de database.
        if (this.versies.some((v) => v.aanvraag === aanvraag && v.volgnummer === versie.volgnummer)) {
          throw new Error('deze versie bestaat al (primaire sleutel in de database)');
        }
        this.versies.push({ ...versie, aanvraag });
      },
      voegAanbiedingToe: async (melding, aanvraag, aanbieding) => {
        eisLock(melding);
        if (this.aanbiedingen.some((a) => a.aanvraag === aanvraag && a.volgnummer === aanbieding.volgnummer)) {
          throw new Error('deze versie is al aangeboden (primaire sleutel in de database)');
        }
        this.aanbiedingen.push({ ...aanbieding, aanvraag });
      },
      voegToetsToe: async (melding, aanvraag, toets) => {
        eisLock(melding);
        if (this.toetsen.some((t) => t.aanvraag === aanvraag && t.volgnummer === toets.volgnummer)) {
          throw new Error('deze aanbieding is al getoetst (primaire sleutel in de database)');
        }
        this.toetsen.push({ ...toets, aanvraag });
      },
      voegBeschikkingToe: async (melding, aanvraag, beschikking) => {
        eisLock(melding);
        if (this.beschikkingen.some((b) => b.aanvraag === aanvraag)) {
          throw new Error('deze aanvraag heeft al een beschikking (primaire sleutel in de database)');
        }
        this.beschikkingen.push({ ...beschikking, aanvraag });
      },
      rondAf: async (melding) => {
        eisLock(melding);
        this.meldingen = this.meldingen.map((m) => (m.id === melding ? { ...m, status: 'afgerond' } : m));
      },
      // Een auditregel van een weigering of van `... bezet` neemt geen lock.
      schrijfAudit: async (regel) => {
        this.audit.push({ gemeente, regel });
      },
    };

    try {
      return await werk(opslag);
    } catch (fout) {
      this.aanvragen = kopie.aanvragen;
      this.versies = kopie.versies;
      this.aanbiedingen = kopie.aanbiedingen;
      this.toetsen = kopie.toetsen;
      this.beschikkingen = kopie.beschikkingen;
      this.meldingen = kopie.meldingen;
      this.berichten = kopie.berichten;
      this.audit = kopie.audit;
      throw fout;
    } finally {
      for (const melding of vast) this.#locks.delete(melding);
      geefVrij();
    }
  }
}
