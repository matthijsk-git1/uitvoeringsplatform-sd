// Welke app een BFF-proces bedient (ADR-0026): de werkplek voor medewerkers of het portaal voor de
// inwoner. Dezelfde code, twee processen, elk met een eigen client, eigen cookies en een eigen origin.

export const APPS = ['werkplek', 'portaal'] as const;
export type App = (typeof APPS)[number];

/**
 * Past iemand met deze rollen (zoals de API ze uit het token haalt) bij de app? Het portaal eist de
 * rol inwoner; de werkplek weigert die. Een extra laag: de API toetst elke route zelf (ADR-0025).
 */
export function rolPastBijApp(app: App, rollen: readonly string[]): boolean {
  const inwoner = rollen.includes('inwoner');
  return app === 'portaal' ? inwoner : !inwoner;
}

/**
 * Mag dit pad (het deel na /api, al door de URL-parser genormaliseerd) van deze app naar de API?
 * Het portaal alleen /ik en /portaal/*, de werkplek alles behalve /portaal. Een dubbele of
 * gecodeerde slash of backslash nooit: die kan een router anders lezen dan deze controle. Zonder
 * onderscheid tussen hoofd- en kleine letters, zoals de router van de API (Express).
 */
export function padPastBijApp(app: App, pad: string): boolean {
  if (!pad.startsWith('/') || pad.includes('//') || /%2f|%5c|\\/i.test(pad)) return false;
  const klein = pad.toLowerCase();
  const portaal = klein === '/portaal' || klein.startsWith('/portaal/');
  return app === 'portaal' ? klein === '/ik' || klein.startsWith('/portaal/') : !portaal;
}
