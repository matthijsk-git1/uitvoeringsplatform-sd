import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import type { Inwoner } from '../../personen/application/inwoner.js';
import { type Auditspoor, type Raadpleging, samenvatten } from '../domain/raadpleging.js';

// R-024 Wie zag mijn gegevens (docs/context/wmo-melding/regels.md; ADR-0036). De inwoner ziet de auditregels die over hem gaan, uit elk
// domein, per dag samengevat (domain/raadpleging.ts). Deze module leest zelf niets: elk domein levert een bron, beslist daar of deze
// inwoner het mag zien, en schrijft daar zijn eigen auditregel (zoals berichten/postvak.ts).

/** De velden van een regel in het antwoord, met een test erop (ADR-0024, aanvulling 2026-12-03). Geen ID, naam van een medewerker of tijd; de naam van de aanbieder wel (R-031, K6). */
export const RAADPLEGINGEN_VELDEN = [
  'datum',
  'rol',
  'wat',
  'doel',
  'aantal',
  'meldingsdatum',
] as const satisfies readonly (keyof Raadpleging)[];

/** Het ene veld dat er alleen bij een verstrekking aan de aanbieder bij komt: de naam van de aanbieder (R-031, K6). */
export const RAADPLEGING_VELD_BIJ_VERSTREKKING = 'aanbieder' as const satisfies keyof Raadpleging;

/** Het ene veld dat er alleen bij bijzondere bijstand bij komt: de datum van de aanvraag (R-072 van inkomen). */
export const RAADPLEGING_VELD_BIJ_BIJSTAND = 'bijstandsaanvraagdatum' as const satisfies keyof Raadpleging;

/** De velden die er alleen bij jeugdhulp bij komen: de datum van de aanvraag en de voornaam van het kind (V-J26). */
export const RAADPLEGING_VELDEN_BIJ_JEUGDHULP = [
  'jeugdaanvraagdatum',
  'voornaam',
] as const satisfies readonly (keyof Raadpleging)[];

/** Wat een domein over deze inwoner in de audit heeft. */
export interface GevondenSporen {
  /** Het interne ID van de inwoner, om de eigen handelingen te herkennen. */
  readonly persoon: string;
  /** In willekeurige volgorde. */
  readonly sporen: readonly Auditspoor[];
}

export interface Raadplegingenbron {
  readonly domein: Domein;
  /** Undefined als de gemeente deze inwoner niet kent: er is niets te tonen en niets geraadpleegd. Gooit `GeenInwoner` zonder de rol. */
  lees(inwoner: Inwoner): Promise<GevondenSporen | undefined>;
}

export class RaadplegingenBekijken {
  readonly #bronnen: readonly [Raadplegingenbron, ...Raadplegingenbron[]];

  constructor(...bronnen: readonly [Raadplegingenbron, ...Raadplegingenbron[]]) {
    this.#bronnen = bronnen;
  }

  /** Faalt een bron, dan faalt het geheel: een lijst waarin stil een domein ontbreekt, zegt iets wat niet klopt. */
  async bekijk(inwoner: Inwoner): Promise<Raadpleging[]> {
    let persoon: string | null = null;
    const sporen: Auditspoor[] = [];
    for (const bron of this.#bronnen) {
      const gevonden = await bron.lees(inwoner);
      if (gevonden === undefined) continue;
      persoon = gevonden.persoon;
      for (const spoor of gevonden.sporen) sporen.push(spoor);
    }
    // Veld voor veld uit de samenvatting, niets met `...` (ADR-0024, aanvulling 2026-12-03).
    return samenvatten(sporen, { persoon, inlog: inwoner.id }).map(
      ({
        datum,
        rol,
        wat,
        doel,
        aantal,
        meldingsdatum,
        aanbieder,
        bijstandsaanvraagdatum,
        jeugdaanvraagdatum,
        voornaam,
      }) => ({
        datum,
        rol,
        wat,
        doel,
        aantal,
        meldingsdatum,
        ...(aanbieder === undefined ? {} : { aanbieder }),
        ...(bijstandsaanvraagdatum === undefined ? {} : { bijstandsaanvraagdatum }),
        ...(jeugdaanvraagdatum === undefined ? {} : { jeugdaanvraagdatum }),
        ...(voornaam === undefined ? {} : { voornaam }),
      }),
    );
  }
}
