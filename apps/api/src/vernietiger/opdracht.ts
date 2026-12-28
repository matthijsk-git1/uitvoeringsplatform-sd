import type { Objectenverslag } from '../archief/application/objecten-opruimen.js';
import type { Rondeverslag } from '../archief/application/vernietigronde.js';

// Wat het beheercommando op de opdrachtregel leest en wat het op het scherm zet (R-036; ADR-0041, optie 6A). Alleen
// nummers van zaken, redenen en aantallen: nooit iets uit een zaak (ADR-0003).

export interface Opdracht {
  readonly gemeente: string;
  /** Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. */
  readonly voerUit: boolean;
  /** Met `--zaak=<nummer>` (meer dan één keer mag) alleen die zaken; zonder: alles wat aan de beurt is. */
  readonly zaken: readonly string[] | undefined;
}

export const GEBRUIK = 'gebruik: vernietiger/main.js <gemeente> [--voer-uit] [--zaak=<nummer> ...]';

const ZAAK = '--zaak=';

/**
 * Eén gemeente, hoogstens één keer `--voer-uit` en zo nodig `--zaak=<nummer>`; al het andere is een fout, zodat een
 * tikfout niets vernietigt.
 */
export function leesOpdracht(argumenten: readonly string[]): Opdracht | undefined {
  const vlaggen = argumenten.filter((a) => a.startsWith('-'));
  const rest = argumenten.filter((a) => !a.startsWith('-'));
  const [gemeente] = rest;
  if (gemeente === undefined || rest.length !== 1) return undefined;
  const zaken = vlaggen.filter((v) => v.startsWith(ZAAK)).map((v) => v.slice(ZAAK.length));
  const overig = vlaggen.filter((v) => !v.startsWith(ZAAK));
  if (overig.some((v) => v !== '--voer-uit') || overig.length > 1) return undefined;
  if (zaken.some((z) => z.trim() === '')) return undefined;
  return { gemeente, voerUit: overig.length === 1, zaken: zaken.length > 0 ? zaken : undefined };
}

const aantal = (n: number, een: string, meer: string): string => `${n} ${n === 1 ? een : meer}`;

/** De regels van het verslag, in een vaste volgorde. `scripts/cluster/vernietig.sh` leest de regel `klaar:`. */
export function verslagregels(verslag: Rondeverslag): string[] {
  const regels: string[] = [];
  if (!verslag.uitgevoerd) regels.push('proef: er wordt niets vernietigd; met --voer-uit wel');
  for (const zaak of verslag.vernietigd)
    regels.push(`${verslag.uitgevoerd ? 'vernietigd' : 'zou vernietigen'} ${zaak}`);
  for (const g of verslag.geweigerd) {
    regels.push(
      `${verslag.uitgevoerd ? 'geweigerd' : 'zou weigeren'} ${g.zaak}: ${g.reden}${g.zonderTeamleider ? ' (het team heeft geen teamleider)' : ''}`,
    );
  }
  for (const zaak of verslag.bezet) regels.push(`bezet ${zaak}: niets veranderd, probeer later opnieuw`);
  if (verslag.uitgesteld > 0) {
    regels.push(`uitgesteld ${aantal(verslag.uitgesteld, 'zaak', 'zaken')}: start het commando opnieuw voor de rest`);
  }
  regels.push(
    `klaar: ${verslag.uitgevoerd ? 'vernietigd' : 'zou vernietigen'} ${aantal(verslag.vernietigd.length, 'zaak', 'zaken')}` +
      ` (${aantal(verslag.documenten, 'document', 'documenten')}${verslag.uitgevoerd ? `, ${aantal(verslag.personen, 'persoon', 'personen')}` : ''})` +
      `, geweigerd ${verslag.geweigerd.length}, bezet ${verslag.bezet.length}, uitgesteld ${verslag.uitgesteld}`,
  );
  return regels;
}

/**
 * De regel over de objectopslag, na de regel `klaar:`. Zaken waarvan een object bleef staan, staan er met hun nummer
 * bij; de sleutel van een object nooit.
 */
export function objectenregel(verslag: Objectenverslag): string {
  if (!verslag.uitgevoerd) {
    return `objecten: ${aantal(verslag.objecten, 'object wacht', 'objecten wachten')} nog op vernietigen, van ${aantal(verslag.zaken.length, 'zaak', 'zaken')} met een onvolledige verklaring`;
  }
  const mislukt =
    verslag.mislukt.length > 0 ? `; niet gelukt bij ${verslag.mislukt.join(', ')}: start het commando opnieuw` : '';
  return (
    `objecten: verwijderd ${aantal(verslag.objecten, 'object', 'objecten')} (${aantal(verslag.versies, 'versie', 'versies')}), ` +
    `verklaring compleet voor ${aantal(verslag.zaken.length, 'zaak', 'zaken')}${mislukt}`
  );
}

/** De regel over het vernietigingsregister, na een echte run (AUD-038). `scripts/cluster/vernietig.sh` leest hem. */
export function registerregel(geschreven: { readonly verklaringen: number; readonly objecten: number }): string {
  return (
    `register: bijgewerkt, ${aantal(geschreven.verklaringen, 'verklaring', 'verklaringen')}, ` +
    `${aantal(geschreven.objecten, 'object wacht', 'objecten wachten')} nog`
  );
}
