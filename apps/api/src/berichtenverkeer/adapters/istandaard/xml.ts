// Een kleine schrijver voor XML (ADR-0039, optie 1A): elementen met tekst, in de volgorde waarin ze worden gegeven.
// Geen attributen behalve de namespaces op de wortel, geen commentaar, geen CDATA. De XSD-validatie toetst het
// resultaat; deze schrijver zorgt alleen dat tekst nooit opmaak wordt.

/** Een teken dat XML 1.0 niet toelaat (stuurtekens, losse surrogaten, U+FFFE en U+FFFF). */
const NIET_TOEGESTAAN =
  // eslint-disable-next-line no-control-regex -- juist de stuurtekens moeten geweigerd worden
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

export class OngeldigTeken extends Error {
  constructor(readonly element: string) {
    super(`${element}: een teken dat XML niet toelaat`);
    this.name = 'OngeldigTeken';
  }
}

export function tekst(element: string, waarde: string): string {
  if (NIET_TOEGESTAAN.test(waarde)) throw new OngeldigTeken(element);
  return waarde.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\r', '&#13;');
}

export type Knoop = readonly [naam: string, inhoud: string | number | readonly (Knoop | undefined)[]];

/** Eén element met zijn kinderen; `undefined` in de lijst is een optioneel element dat ontbreekt. */
export function element([naam, inhoud]: Knoop): string {
  const binnen =
    typeof inhoud === 'string' || typeof inhoud === 'number'
      ? tekst(naam, String(inhoud))
      : inhoud
          .filter((k) => k !== undefined)
          .map(element)
          .join('');
  return `<${naam}>${binnen}</${naam}>`;
}

/** Het hele document: de wortel met haar namespaces (voorvoegsel naar URI; '' is de standaardnamespace). */
export function document(
  wortel: string,
  namespaces: Readonly<Record<string, string>>,
  kinderen: readonly Knoop[],
): string {
  const ns = Object.entries(namespaces)
    .map(
      ([voorvoegsel, uri]) =>
        ` xmlns${voorvoegsel ? `:${voorvoegsel}` : ''}="${tekst(wortel, uri).replaceAll('"', '&quot;')}"`,
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<${wortel}${ns}>${kinderen.map(element).join('')}</${wortel}>\n`;
}
