import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { opNaamDanId } from '../../volgorde.js';
import { type Begin, plekOp, type Stapsamenvatting, vatPlekkenSamen } from '../domain/stap.js';

// Wat een teamleider ziet van waar het werk ligt (ADR-0053), in elk domein in dezelfde vorm: per eigen team en per stap een aantal, en van één stap
// de zaken. Nooit per medewerker: geen naam, geen intern ID en geen filter op consulent.

export interface Team {
  readonly id: string;
  readonly naam: string;
}

export interface Teamstappen<S extends string, W extends string> extends Team {
  readonly stappen: readonly Stapsamenvatting<S, W>[];
}

export interface Stappenoverzicht<S extends string, W extends string> {
  readonly peildatum: Kalenderdatum;
  readonly teams: readonly Teamstappen<S, W>[];
}

/** De termijn die nu loopt; alles null als er geen loopt. `einddatum` is ook null als de dag nog niet te berekenen is. */
export interface Staptermijn<N extends string, T extends string> {
  readonly termijn: N | null;
  readonly einddatum: Kalenderdatum | null;
  readonly termijnstatus: T | null;
  readonly resterendeDagen: number | null;
}

export const GEEN_TERMIJN = { termijn: null, einddatum: null, termijnstatus: null, resterendeDagen: null } as const;

export interface ZaakInStap<N extends string, T extends string> extends Staptermijn<N, T> {
  readonly zaaknummer: string;
  readonly dagen: number;
}

export interface ZakenInStap<S extends string, N extends string, T extends string> {
  readonly peildatum: Kalenderdatum;
  readonly team: Team;
  readonly stap: S;
  readonly zaken: readonly ZaakInStap<N, T>[];
}

/** Vaste velden: een test per domein bewaakt dat er geen veld bij komt, zodat er niet ongemerkt cijfers per medewerker ontstaan. */
export const STAPPEN_VELDEN = {
  overzicht: ['peildatum', 'teams'],
  team: ['id', 'naam', 'stappen'],
  stap: ['stap', 'wachtOp', 'aantal', 'langstWachtend'],
  zaken: ['peildatum', 'team', 'stap', 'zaken'],
  zaak: ['zaaknummer', 'dagen', 'termijn', 'einddatum', 'termijnstatus', 'resterendeDagen'],
} as const satisfies {
  readonly overzicht: readonly (keyof Stappenoverzicht<string, string>)[];
  readonly team: readonly (keyof Teamstappen<string, string>)[];
  readonly stap: readonly (keyof Stapsamenvatting<string, string>)[];
  readonly zaken: readonly (keyof ZakenInStap<string, string, string>)[];
  readonly zaak: readonly (keyof ZaakInStap<string, string>)[];
};

/** Een zaak met de stap waar ze in ligt; `begin` is null als er niets meer te doen is. */
export interface GeplaatsteZaak<S extends string> {
  readonly id: string;
  readonly team: string;
  readonly zaaknummer: string;
  readonly begin: Begin<S> | null;
}

/** Per team op naam de stappen; een zaak telt bij het team waar ze nu ligt. */
export const overzichtVan = <S extends string, W extends string>(
  teams: readonly Team[],
  zaken: readonly GeplaatsteZaak<S>[],
  /** Van één team, want welke stappen er staan kan van de zaken afhangen. */
  stappen: (aanwezig: ReadonlySet<S>) => readonly S[],
  wachtOp: Readonly<Record<S, W>>,
  peildatum: Kalenderdatum,
): Stappenoverzicht<S, W> => ({
  peildatum,
  teams: [...teams].sort(opNaamDanId).map(({ id, naam }) => {
    const plekken = zaken.flatMap((z) => (z.team === id && z.begin ? [plekOp(z.begin, peildatum)] : []));
    return { id, naam, stappen: vatPlekkenSamen(stappen(new Set(plekken.map((p) => p.stap))), wachtOp, plekken) };
  }),
});

/** De zaken die nu in deze stap liggen, de langst wachtende bovenaan. */
export const zakenIn = <Z extends GeplaatsteZaak<string>, N extends string, T extends string>(
  zaken: readonly Z[],
  stap: string,
  peildatum: Kalenderdatum,
  termijn: (zaak: Z) => Staptermijn<N, T>,
): { readonly id: string; readonly zaak: ZaakInStap<N, T> }[] =>
  zaken
    .flatMap((z) => {
      if (z.begin?.stap !== stap) return [];
      const { dagen } = plekOp(z.begin, peildatum);
      return [{ id: z.id, zaak: { zaaknummer: z.zaaknummer, dagen, ...termijn(z) } }];
    })
    .sort((a, b) => b.zaak.dagen - a.zaak.dagen || a.zaak.zaaknummer.localeCompare(b.zaak.zaaknummer));
