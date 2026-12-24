import type { App } from '../app-soort.js';

// Na het inloggen bij het bericht uit de kennisgeving (Awb art. 2:10 lid 2; ADR-0031, aanvulling 2026-12-05, V1;
// ADR-0018 en ADR-0026, aanvulling 2026-12-05). Het doel is een ID, nooit een adres: de BFF bouwt het adres zelf
// uit de origin van de app, een vast pad en het ID. Zo kan geen invoer naar een andere site leiden (dreigingsmodel
// kennisgeving KG12, open redirect). Of het bericht van de inwoner is, beslist de API (404 met een auditregel).

/** Het ID van een bericht: letters, cijfers en streepjes, hoogstens 100 tekens. Geen punt, slash of procent. */
const BERICHT_ID = /^[A-Za-z0-9-]{1,100}$/;

/**
 * Het bericht uit `?bericht=` bij het inloggen, als het een geldig ID is en de app het portaal. Alles anders
 * (een adres, meer dan één waarde, de werkplek) geeft geen doel: dan gewoon inloggen, zonder fout.
 */
export function berichtUitVerzoek(app: App, waarde: unknown): string | undefined {
  if (app !== 'portaal' || typeof waarde !== 'string' || !BERICHT_ID.test(waarde)) return undefined;
  return waarde;
}

/** Waar de browser na een geslaagde inlog heen gaat: de app zelf, of het bericht in de app. */
export function adresNaInloggen(appUrl: string, bericht: string | undefined): string {
  return bericht === undefined ? `${appUrl}/` : `${appUrl}/berichten/${encodeURIComponent(bericht)}`;
}
