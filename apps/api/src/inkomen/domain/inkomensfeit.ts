import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Centen } from './centen.js';
import type { Leefvorm } from './route.js';

// R-060, R-065 en R-070 De feiten bij een aanvraag, met twee data (docs/context/inkomen/regels.md; ADR-0047, optie 3A en de aanvulling van 2026-12-26).
// Eigen productregels [P]:
// - `geldtVanaf` is de dag waarop iets waar werd, `bekendOp` de dag waarop de gemeente het wist. Zo is later te zeggen wat er bij een besluit bekend was.
// - Een verandering is een nieuw feit met een nieuwe `geldtVanaf`. Een correctie wijst het feit aan dat ze vervangt.
// - B-020 art. 5 lid 1 onder c [F]: bij vermogen staat er alleen een bedrag als het boven de getoonde grens ligt.
// `teruggave` en `toevoeging ingetrokken` komen met het tweede besluit (stap I8).

export type Feitwaarde =
  | { readonly soort: 'eigen bijdrage'; readonly bedrag: Centen }
  /** Netto per maand, met vakantietoeslag (U3). */
  | { readonly soort: 'inkomen'; readonly bedrag: Centen }
  | { readonly soort: 'vermogen'; readonly getoondeGrens: Centen; readonly bedrag: Centen | null }
  | { readonly soort: 'leefvorm'; readonly leefvorm: Leefvorm };

export type Feitsoort = Feitwaarde['soort'];

export type Inkomensfeit = Feitwaarde & {
  /** Het volgnummer binnen de aanvraag. */
  readonly volgnummer: number;
  readonly geldtVanaf: Kalenderdatum;
  readonly bekendOp: Kalenderdatum;
  /** Bij een correctie: het volgnummer van het feit dat niet klopte. */
  readonly vervangt: number | null;
};

/** Wat er op `dag` gold, voor zover op `bekend` bekend; null als er dan niets over bekend was. */
export function geldendFeit<S extends Feitsoort>(
  feiten: readonly Inkomensfeit[],
  soort: S,
  dag: Kalenderdatum,
  bekend: Kalenderdatum,
): Extract<Inkomensfeit, { soort: S }> | null {
  const toenBekend = feiten.filter(
    (f): f is Extract<Inkomensfeit, { soort: S }> => f.soort === soort && f.bekendOp <= bekend,
  );
  const vervangen = new Set(toenBekend.map((f) => f.vervangt));
  return toenBekend
    .filter((f) => !vervangen.has(f.volgnummer) && f.geldtVanaf <= dag)
    .reduce<Extract<Inkomensfeit, { soort: S }> | null>(
      (laatste, f) =>
        laatste === null ||
        f.geldtVanaf > laatste.geldtVanaf ||
        (f.geldtVanaf === laatste.geldtVanaf && f.volgnummer > laatste.volgnummer)
          ? f
          : laatste,
      null,
    );
}

export type Feitfout = 'bekend op in de toekomst' | 'correctie van een onbekend feit' | 'feit is al vervangen';

/** Waarom een nieuw feit niet bij de aanvraag kan, of null. */
export function feitfout(
  feiten: readonly Inkomensfeit[],
  nieuw: Pick<Inkomensfeit, 'soort' | 'bekendOp' | 'vervangt'>,
  vandaag: Kalenderdatum,
): Feitfout | null {
  if (nieuw.bekendOp > vandaag) return 'bekend op in de toekomst';
  if (nieuw.vervangt === null) return null;
  const oud = feiten.find((f) => f.volgnummer === nieuw.vervangt);
  if (oud === undefined || oud.soort !== nieuw.soort) return 'correctie van een onbekend feit';
  return feiten.some((f) => f.vervangt === nieuw.vervangt) ? 'feit is al vervangen' : null;
}
