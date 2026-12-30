import type { RolInTeam } from '../../autorisatie/domain/teamrollen.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { FORMULIEREN, type Formuliernaam, SCHERMEN, type Soort, type Teller } from './gebruik.js';

// R-087 De aantallen per maand, voor de beheerder van de gemeente (docs/context/wmo-melding/regels.md; ADR-0054). Eigen productregel [P]. Elk scherm en elk
// formulier staat erin, ook met nul: juist wat niemand gebruikt, is het antwoord.

/** Eén teller zoals hij is bewaard. */
export interface Weekteller extends Teller {
  readonly week: Kalenderdatum;
  readonly aantal: number;
}

export interface Schermgebruik {
  readonly rol: RolInTeam;
  readonly scherm: string;
  readonly geopend: number;
}

export interface Formuliergebruik {
  readonly rol: RolInTeam;
  readonly formulier: Formuliernaam;
  readonly begonnen: number;
  readonly opgeslagen: number;
  readonly nietOpgeslagen: number;
  /** Het onderdeel waar het vaakst iemand stopte, of null als dat niet voorkwam. */
  readonly stoptBij: string | null;
  /** Wat het opslaan het vaakst tegenhield, of null. */
  readonly tegengehoudenDoor: string | null;
}

export interface Maandgebruik {
  /** JJJJ-MM. */
  readonly maand: string;
  readonly schermen: readonly Schermgebruik[];
  readonly formulieren: readonly Formuliergebruik[];
}

/** Een week telt bij de maand waarin haar donderdag valt: daar liggen de meeste dagen. */
export const maandVan = (week: Kalenderdatum): string => plusDagen(week, 3).slice(0, 7);

/** De naam met het hoogste aantal; bij gelijke aantallen de eerste op alfabet. */
function vaakst(tellers: readonly Weekteller[], soort: Soort): string | null {
  const per = new Map<string, number>();
  for (const t of tellers) if (t.soort === soort) per.set(t.bij, (per.get(t.bij) ?? 0) + t.aantal);
  return [...per].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1))[0]?.[0] ?? null;
}

const som = (tellers: readonly Weekteller[], soort: Soort): number =>
  tellers.filter((t) => t.soort === soort).reduce((totaal, t) => totaal + t.aantal, 0);

function gebruikIn(maand: string, tellers: readonly Weekteller[]): Maandgebruik {
  const over = (onderwerp: string) => tellers.filter((t) => t.onderwerp === onderwerp);
  return {
    maand,
    schermen: (Object.keys(SCHERMEN) as RolInTeam[]).flatMap((rol) =>
      SCHERMEN[rol].map((scherm) => ({ rol, scherm, geopend: som(over(scherm), 'geopend') })),
    ),
    formulieren: (Object.keys(FORMULIEREN) as Formuliernaam[]).map((formulier) => {
      const eigen = over(formulier);
      const [begonnen, opgeslagen] = [som(eigen, 'begonnen'), som(eigen, 'opgeslagen')];
      return {
        rol: FORMULIEREN[formulier].rol,
        formulier,
        begonnen,
        opgeslagen,
        // Begonnen in de ene week en opgeslagen in de volgende kan in een maand meer opgeslagen dan begonnen geven.
        nietOpgeslagen: Math.max(0, begonnen - opgeslagen),
        stoptBij: vaakst(eigen, 'gestopt'),
        tegengehoudenDoor: vaakst(eigen, 'tegengehouden'),
      };
    }),
  };
}

/** De maanden met tellers, de laatste eerst. */
export function perMaand(tellers: readonly Weekteller[]): readonly Maandgebruik[] {
  const maanden = [...new Set(tellers.map((t) => maandVan(t.week)))].sort().reverse();
  return maanden.map((maand) =>
    gebruikIn(
      maand,
      tellers.filter((t) => maandVan(t.week) === maand),
    ),
  );
}
