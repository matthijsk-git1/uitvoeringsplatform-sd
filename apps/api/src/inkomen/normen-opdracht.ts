import type { Normenverslag } from './application/normen-bijwerken.js';
import { centen, formatteerBedrag } from './domain/centen.js';
import type { Aandachtspunt, Parameterinvoer } from './domain/parameterinvoer.js';
import { PARAMETERS } from './domain/parameters.js';

// Wat het commando `normen` op de opdrachtregel leest en wat het op het scherm zet (ADR-0048). Er staat niets van een inwoner in.

export interface Normenopdracht {
  readonly bestand: string;
  /** Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. */
  readonly voerUit: boolean;
}

export const GEBRUIK = 'gebruik: normen-cli.js <bestand.json> [--voer-uit]';

/** Een bestand en hoogstens één keer `--voer-uit`; al het andere is een fout, zodat een tikfout niets verandert. */
export function leesNormenopdracht(argumenten: readonly string[]): Normenopdracht | undefined {
  const vlaggen = argumenten.filter((a) => a.startsWith('-'));
  const [bestand, ...rest] = argumenten.filter((a) => !a.startsWith('-'));
  if (bestand === undefined || rest.length > 0) return undefined;
  if (vlaggen.length > 1 || vlaggen.some((v) => v !== '--voer-uit')) return undefined;
  return { bestand, voerUit: vlaggen.length === 1 };
}

const toon = ({ naam, waarde, bron }: Parameterinvoer) => {
  const { eenheid } = PARAMETERS[naam];
  return `${eenheid === 'centen' ? formatteerBedrag(centen(waarde)) : `${waarde} ${eenheid}`}, bron ${bron}`;
};

const aandachtsregel = (punt: Aandachtspunt): string => {
  switch (punt.soort) {
    case 'loopt af':
      return `let op: ${punt.naam} loopt af op ${punt.dag}; daarna wordt er niet meer gerekend`;
    case 'begint nog':
      return `let op: ${punt.naam} geldt pas vanaf ${punt.dag}`;
    case 'ontbreekt':
      return `let op: ${punt.naam} heeft geen bedrag dat nu geldt; er wordt niet gerekend`;
  }
};

/** De regels van het verslag, in een vaste volgorde. `scripts/ci/test-inrichten.sh` leest de regel `klaar:`. */
export function normenregels(verslag: Normenverslag): string[] {
  const doen = verslag.uitgevoerd ? 'toegevoegd' : 'zou toevoegen';
  return [
    ...(verslag.uitgevoerd ? [] : ['proef: er verandert niets; met --voer-uit wel']),
    ...verslag.nieuw.map(
      ({ rij, vervangt }) =>
        `${doen} ${rij.naam} van ${rij.geldtVan} tot en met ${rij.geldtTotEnMet}: ${toon(rij)}` +
        (vervangt === undefined
          ? ''
          : `; vervangt ${vervangt.geldtVan} tot en met ${vervangt.geldtTotEnMet}: ${toon(vervangt)}`),
    ),
    ...verslag.aandacht.map(aandachtsregel),
    `klaar: ${doen} ${verslag.nieuw.length}, ongewijzigd ${verslag.ongewijzigd}`,
  ];
}
