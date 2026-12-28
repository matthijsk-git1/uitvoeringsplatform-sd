import type { MijnTeams } from './bff/mijn-teams';

// De namen bij de interne ID's van de teamwerkvoorraad (beslispunt C in plan-werkplek-herverdelen-en-overdragen.md;
// ADR-0034): de teamnaam en de weergavenaam van een consulent, uit `GET /api/mijn-teams`. Geen extra veld in de
// teamwerkvoorraad. Is een naam onbekend, dan zegt het scherm dat; het interne ID van een medewerker komt nooit in
// beeld (T2, "nooit de gebruikersnaam").

/** Een keuze in de keuzelijst: het interne ID als waarde, en een naam die in beeld staat. */
export interface Keuze {
  id: string;
  label: string;
}

export interface Teamnamen {
  /** De naam van een eigen team, of van een team waar een zaak heen kan; anders undefined. */
  team(id: string): string | undefined;
  /** De teams waar een zaak van dit team heen kan, in de volgorde van de API (R-010, AUD-017). */
  andereTeams(team: string): Keuze[];
  /**
   * Aan wie een melding is toegewezen, in woorden: de naam, of wat er bekend is. `null` is aan niemand.
   */
  toegewezen(consulent: string | null): string;
  /** De naam van een consulent, of een omschrijving zonder ID: voor "nu bij" en na het herverdelen. */
  consulent(id: string): string;
  /** Elke consulent van de eigen teams met een naam, één keer, voor het filter op de teamwerkvoorraad. */
  consulenten: Keuze[];
  /** De consulenten van een team voor de keuzelijst, in de volgorde van de API; wie de melding nu heeft, met een opmerking. */
  keuzes(team: string, huidig: string | null): Keuze[];
}

/** Hoe een zaak in dit domein heet: bij de Wmo een melding, bij Jeugd een aanvraag. */
export type Zaakwoord = 'melding' | 'aanvraag';

const ONBEKEND = 'Naam onbekend';

/** Teams of consulenten voor een keuzelijst, op naam; bij twee met dezelfde naam zegt de keuzelijst dat, zonder ID. */
export function teamkeuzes(teams: readonly { readonly id: string; readonly naam: string }[]): Keuze[] {
  return teams.map((t, i) => {
    const zelfde = teams.filter((ander) => ander.naam === t.naam).length;
    const nummer = teams.slice(0, i + 1).filter((ander) => ander.naam === t.naam).length;
    return { id: t.id, label: zelfde > 1 ? `${t.naam} (${nummer} van ${zelfde} met deze naam)` : t.naam };
  });
}

/** De namen uit de eigen teams. Een consulent in meer teams heeft overal dezelfde naam: die volgt uit zijn ID. */
export function teamnamen(mijnTeams: MijnTeams, zaakwoord: Zaakwoord = 'melding'): Teamnamen {
  const namen = new Map<string, string | null>();
  for (const team of mijnTeams.teams) for (const c of team.consulenten) namen.set(c.id, c.naam);

  return {
    team: (id) => [...mijnTeams.teams, ...mijnTeams.teams.flatMap((t) => t.andereTeams)].find((t) => t.id === id)?.naam,
    andereTeams: (team) => teamkeuzes(mijnTeams.teams.find((t) => t.id === team)?.andereTeams ?? []),
    toegewezen(consulent) {
      if (consulent === null) return 'niet toegewezen';
      if (!namen.has(consulent)) return 'toegewezen, niet aan een consulent van jouw teams';
      return namen.get(consulent) ?? 'toegewezen, naam onbekend';
    },
    consulenten: teamkeuzes([...namen].flatMap(([id, naam]) => (naam === null ? [] : [{ id, naam }]))),
    consulent(id) {
      if (!namen.has(id)) return 'een consulent buiten jouw teams';
      return namen.get(id) ?? 'een consulent zonder bekende naam';
    },
    keuzes(team, huidig) {
      const consulenten = mijnTeams.teams.find((t) => t.id === team)?.consulenten ?? [];
      const basis = consulenten.map((c) => c.naam ?? ONBEKEND);
      // [A] Twee consulenten met dezelfde naam (of zonder naam) zijn alleen aan het ID te onderscheiden, en dat komt
      // niet in beeld (dreigingsmodel `verdelen.md`, T5). De keuzelijst zegt dan dat er meer zijn, op volgorde.
      return consulenten.map((c, i) => {
        const naam = basis[i] ?? ONBEKEND;
        const zelfde = basis.filter((b) => b === naam).length;
        const nummer = basis.slice(0, i + 1).filter((b) => b === naam).length;
        const telling =
          zelfde > 1 ? ` (${nummer} van ${zelfde} ${c.naam === null ? 'zonder naam' : 'met deze naam'})` : '';
        const nu = c.id === huidig ? ` (heeft deze ${zaakwoord} nu)` : '';
        return { id: c.id, label: `${naam}${telling}${nu}` };
      });
    },
  };
}

/** Zonder de eigen teams (die konden niet worden opgehaald): alleen toegewezen of niet, zoals in T1. */
export const zonderNamen: Pick<Teamnamen, 'toegewezen'> = {
  toegewezen: (consulent) => (consulent === null ? 'niet toegewezen' : 'toegewezen'),
};
