import { type Kalenderdatum, kalenderdatum } from '../kalender/domain/kalenderdatum.js';
import type { Wijktabelverslag } from './application/wijktabel-inlezen.js';

// Wat het commando `wijken` op de opdrachtregel leest en wat het op het scherm zet (R-081). De tabel bevat adressen, geen personen; het verslag noemt
// alleen wijken en aantallen.

export interface Wijkenopdracht {
  readonly gemeente: string;
  readonly adressen: string;
  readonly wijken: string;
  readonly peildatum: Kalenderdatum;
  /** Zonder `--voer-uit` verandert er niets: het commando toont wat het zou doen. */
  readonly voerUit: boolean;
}

export const GEBRUIK = 'gebruik: wijken-cli.js <gemeente> <adressen.csv> <wijken.csv> <peildatum> [--voer-uit]';

const alsPeildatum = (tekst: string): Kalenderdatum | undefined => {
  try {
    return kalenderdatum(tekst);
  } catch {
    return undefined;
  }
};

/** Vier argumenten en hoogstens één keer `--voer-uit`; al het andere is een fout, zodat een tikfout niets verandert. */
export function leesWijkenopdracht(argumenten: readonly string[]): Wijkenopdracht | undefined {
  const vlaggen = argumenten.filter((a) => a.startsWith('-'));
  const [gemeente, adressen, wijken, dag = '', ...rest] = argumenten.filter((a) => !a.startsWith('-'));
  const peildatum = alsPeildatum(dag);
  if (gemeente === undefined || adressen === undefined || wijken === undefined) return undefined;
  if (peildatum === undefined || rest.length > 0) return undefined;
  if (vlaggen.length > 1 || vlaggen.some((v) => v !== '--voer-uit')) return undefined;
  return { gemeente, adressen, wijken, peildatum, voerUit: vlaggen.length === 1 };
}

/** Een tabel met een tiende minder adressen dan er stonden, is waarschijnlijk niet compleet. */
const DEEL_WEG = 0.1;

/** De regels van het verslag, in een vaste volgorde. `scripts/ci/test-inrichten.sh` leest de regel `klaar:`. */
export function wijkenregels(verslag: Wijktabelverslag): string[] {
  if (verslag.uitkomst === 'ouder dan wat er staat')
    return [`fout: de tabel van ${verslag.staat} staat er al, en die is nieuwer; er is niets veranderd`];
  const { uitkomst, was, tabel, verschil: v } = verslag;
  const stonden = tabel.adressen.length - v.adressenErbij + v.adressenWeg;
  const doen = { ingelezen: 'ingelezen', proef: 'zou inlezen', 'niets veranderd': 'stond er al' }[uitkomst];
  return [
    ...(uitkomst === 'proef' ? ['proef: er verandert niets; met --voer-uit wel'] : []),
    was === null ? 'er stond nog geen tabel' : `er stond een tabel van ${was}`,
    ...v.nieuweWijken.map((w) => `nieuwe wijk ${w.code}: ${w.naam}`),
    ...v.andereNaam.map((w) => `andere naam voor wijk ${w.code}: ${w.naam}, was ${w.was}`),
    ...v.vervallenWijken.map((w) => `let op: wijk ${w.code} (${w.naam}) staat er niet meer in en vervalt`),
    ...(v.adressenWeg > stonden * DEEL_WEG
      ? [`let op: ${v.adressenWeg} van de ${stonden} adressen staan er niet meer in; klopt het bestand?`]
      : []),
    `klaar: ${doen} ${tabel.adressen.length} adressen in ${tabel.wijken.length} wijken, peildatum ${tabel.peildatum}; ` +
      `erbij ${v.adressenErbij}, weg ${v.adressenWeg}, andere wijk of buurt ${v.adressenAnders}`,
  ];
}
