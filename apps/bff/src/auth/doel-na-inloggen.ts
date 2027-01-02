import type { App } from '../app-soort.js';

// Waar de browser na het inloggen heen gaat. In het portaal: het bericht uit de kennisgeving (Awb art. 2:10 lid 2; ADR-0031,
// aanvulling 2026-12-05, V1). In de werkplek: terug naar dezelfde zaak (ADR-0018, aanvulling 2026-12-25; AUD-064). Het verzoek
// geeft een nummer en de naam van een scherm, nooit een adres: de BFF bouwt het adres zelf uit de origin van de app, een vast
// pad en het nummer. Zo kan geen invoer naar een andere site leiden (dreigingsmodel kennisgeving KG12, open redirect). Of
// iemand het bericht of de zaak mag zien, beslist de API (404 met een auditregel).

/** Een nummer: letters, cijfers en streepjes, hoogstens 100 tekens. Geen punt, slash of procent. */
const NUMMER = /^[A-Za-z0-9-]{1,100}$/;

/** De schermen van de werkplek over één zaak. De werkplek geeft dezelfde namen mee (`apps/werkplek/src/zaakdoel.ts`). */
export const ZAAKSCHERMEN: ReadonlyMap<string, string> = new Map([
  ['melding', '/meldingen/:nummer'],
  ['verslag', '/meldingen/:nummer/verslag'],
  ['documenten', '/meldingen/:nummer/documenten'],
  ['besluit', '/meldingen/:nummer/besluit'],
  ['zaakeinde', '/meldingen/:nummer/einde'],
  ['besluit-nemen', '/besluiten/:nummer'],
  ['jeugdaanvraag', '/jeugd/aanvragen/:nummer'],
  ['jeugdbeoordeling', '/jeugd/aanvragen/:nummer/beoordeling'],
  ['jeugdverwijzing', '/jeugd/aanvragen/:nummer/verwijzing'],
  ['jeugddocumenten', '/jeugd/aanvragen/:nummer/documenten'],
  ['jeugdbesluit', '/jeugd/aanvragen/:nummer/besluit'],
  ['jeugdzaakeinde', '/jeugd/aanvragen/:nummer/einde'],
  ['jeugdbesluit-nemen', '/jeugd/besluiten/:nummer'],
  ['bijstandsaanvraag', '/bijstand/aanvragen/:nummer'],
  ['bijstandsbeoordeling', '/bijstand/aanvragen/:nummer/beoordeling'],
  ['bijstandsberekening', '/bijstand/aanvragen/:nummer/berekening'],
  ['bijstandsbesluit', '/bijstand/aanvragen/:nummer/besluit'],
  ['bijstandsbetaling', '/bijstand/aanvragen/:nummer/betaling'],
  ['bijstandsvervolg', '/bijstand/aanvragen/:nummer/vervolg'],
  ['bijstandsbesluit-na-toekenning', '/bijstand/aanvragen/:nummer/vervolgbesluit'],
  ['bijstandsdossier', '/bijstand/aanvragen/:nummer/dossier'],
  ['bijstandsbesluit-nemen', '/bijstand/besluiten/:nummer'],
]);

/** De parameters van `/auth/inloggen/:gemeente`, ongetoetst. */
export interface Doelvraag {
  /** Portaal: het ID van het bericht. */
  readonly bericht?: unknown;
  /** Werkplek: een naam uit `ZAAKSCHERMEN`, en het nummer van de zaak. */
  readonly scherm?: unknown;
  readonly zaak?: unknown;
}

const isNummer = (waarde: unknown): waarde is string => typeof waarde === 'string' && NUMMER.test(waarde);

/**
 * Het pad na het inloggen, of undefined. Alles wat niet past (een adres, meer dan één waarde, een onbekend scherm, een doel
 * van de andere app) geeft geen doel: dan gewoon inloggen, zonder fout.
 */
export function doelUitVerzoek(app: App, { bericht, scherm, zaak }: Doelvraag): string | undefined {
  if (app === 'portaal') return isNummer(bericht) ? `/berichten/${bericht}` : undefined;
  const patroon = typeof scherm === 'string' ? ZAAKSCHERMEN.get(scherm) : undefined;
  return patroon !== undefined && isNummer(zaak) ? patroon.replace(':nummer', zaak) : undefined;
}

/** Waar de browser na een geslaagde inlog heen gaat: de app zelf, of het doel in de app. */
export function adresNaInloggen(appUrl: string, doel: string | undefined): string {
  return `${appUrl}${doel ?? '/'}`;
}
