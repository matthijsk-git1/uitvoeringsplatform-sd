import type { Inrichtverslag } from './application/inrichten.js';
import type { Rij, Waarde, Wijziging } from './domain/inrichtingsbestand.js';

// Wat het commando `inrichten` op de opdrachtregel leest en wat het op het scherm zet (R-050, AUD-050). De inrichting bevat geen gegevens van
// inwoners; van een consulent staat er alleen het ID.

export interface Opdracht {
  readonly gemeente: string;
  readonly bestand: string;
  /** Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. */
  readonly voerUit: boolean;
  /** Voor een noodgeval: zet ook goed wat de gemeente zelf beheert (R-074; ADR-0052). */
  readonly ookVanDeGemeente: boolean;
}

export const GEBRUIK =
  'gebruik: inrichten-cli.js <gemeente> <bestand.json> [--voer-uit] [--ook-wat-de-gemeente-beheert]';
const VLAGGEN = ['--voer-uit', '--ook-wat-de-gemeente-beheert'];

/** Een gemeente, een bestand en elke vlag hoogstens één keer; al het andere is een fout, zodat een tikfout niets verandert. */
export function leesOpdracht(argumenten: readonly string[]): Opdracht | undefined {
  const vlaggen = argumenten.filter((a) => a.startsWith('-'));
  const [gemeente, bestand, ...rest] = argumenten.filter((a) => !a.startsWith('-'));
  if (gemeente === undefined || bestand === undefined || rest.length > 0) return undefined;
  if (new Set(vlaggen).size !== vlaggen.length || vlaggen.some((v) => !VLAGGEN.includes(v))) return undefined;
  return {
    gemeente,
    bestand,
    voerUit: vlaggen.includes('--voer-uit'),
    ookVanDeGemeente: vlaggen.includes('--ook-wat-de-gemeente-beheert'),
  };
}

const toon = (waarde: Waarde | undefined): string =>
  waarde === null || waarde === undefined
    ? 'leeg'
    : typeof waarde === 'boolean'
      ? waarde
        ? 'ja'
        : 'nee'
      : typeof waarde === 'number'
        ? String(waarde)
        : JSON.stringify(waarde);

function regelVan(w: Wijziging, uitgevoerd: boolean): string {
  const kolommen = (rij: Rij) => Object.keys(rij);
  const wat =
    w.soort === 'toevoegen'
      ? kolommen(w.waarden).map((k) => `${k} ${toon(w.waarden[k])}`)
      : kolommen(w.waarden).map((k) => `${k} van ${toon(w.was[k])} naar ${toon(w.waarden[k])}`);
  const doen = uitgevoerd
    ? w.soort === 'toevoegen'
      ? 'toegevoegd'
      : 'gewijzigd'
    : w.soort === 'toevoegen'
      ? 'zou toevoegen'
      : 'zou wijzigen';
  return `${doen} ${w.tabel} ${w.object}: ${wat.join(', ')}`;
}

const regelVanDeGemeente = ({ tabel, object, nu, bestand }: Inrichtverslag['vanDeGemeente'][number]): string =>
  `beheert de gemeente zelf en blijft staan: ${tabel} ${object}: ` +
  Object.keys(nu)
    .map((k) => `${k} ${toon(nu[k])}, in het bestand ${toon(bestand[k])}`)
    .join(', ');

/** De regels van het verslag, in een vaste volgorde. `scripts/ci/test-inrichten.sh` leest de regel `klaar:`. */
export function verslagregels(verslag: Inrichtverslag): string[] {
  if (verslag.fouten.length > 0) {
    return [...verslag.fouten.map((f) => `fout: ${f}`), 'er is niets veranderd: dit kan niet met wat er al staat'];
  }
  const { uitgevoerd, wijzigingen } = verslag;
  const aantal = (soort: Wijziging['soort']) => wijzigingen.filter((w) => w.soort === soort).length;
  return [
    ...(uitgevoerd ? [] : ['proef: er verandert niets; met --voer-uit wel']),
    ...wijzigingen.map((w) => regelVan(w, uitgevoerd)),
    ...verslag.blijft.map((b) => `staat niet in het bestand en blijft staan: ${b.tabel} ${b.object}`),
    ...verslag.vanDeGemeente.map(regelVanDeGemeente),
    `klaar: ${uitgevoerd ? 'toegevoegd' : 'zou toevoegen'} ${aantal('toevoegen')}, ` +
      `${uitgevoerd ? 'gewijzigd' : 'zou wijzigen'} ${aantal('wijzigen')}, ongewijzigd ${verslag.ongewijzigd}, ` +
      `niet in het bestand ${verslag.blijft.length}, van de gemeente zelf ${verslag.vanDeGemeente.length}`,
  ];
}
