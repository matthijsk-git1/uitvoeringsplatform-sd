import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { opNaamDanId } from '../../volgorde.js';
import { type Begin, plekOp, type Stapsamenvatting, vatPlekkenSamen } from '../domain/stap.js';
import { type Duur, type Terugblik, terugblikOp, terugblikVanaf, type Traject } from '../domain/terugblik.js';

// Wat een teamleider ziet van waar het werk ligt (ADR-0053), in elk domein in dezelfde vorm: per eigen team en per stap een aantal, en van één stap
// de zaken. Nooit per medewerker: geen naam, geen intern ID en geen filter op consulent.

export interface Team {
  readonly id: string;
  readonly naam: string;
}

export interface Stapoverzicht<S extends string, W extends string> extends Stapsamenvatting<S, W> {
  /** Hoelang de stap duurde bij zaken die in de laatste drie maanden klaar kwamen; null bij te weinig zaken (R-086 van wmo-melding). */
  readonly duurde: Duur | null;
}

export interface Teamstappen<S extends string, W extends string> extends Team {
  readonly stappen: readonly Stapoverzicht<S, W>[];
  readonly terugblik: Omit<Terugblik<S>, 'stappen'>;
}

export interface Stappenoverzicht<S extends string, W extends string> {
  readonly peildatum: Kalenderdatum;
  /** De eerste dag waarvan wat klaar kwam, meetelt in de terugblik. */
  readonly terugblikVanaf: Kalenderdatum;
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
  overzicht: ['peildatum', 'terugblikVanaf', 'teams'],
  team: ['id', 'naam', 'stappen', 'terugblik'],
  stap: ['stap', 'wachtOp', 'aantal', 'langstWachtend', 'duurde'],
  terugblik: ['geheel', 'gemeente', 'inwoner'],
  duur: ['aantal', 'meestal', 'negenVanTien'],
  zaken: ['peildatum', 'team', 'stap', 'zaken'],
  zaak: ['zaaknummer', 'dagen', 'termijn', 'einddatum', 'termijnstatus', 'resterendeDagen'],
} as const satisfies {
  readonly overzicht: readonly (keyof Stappenoverzicht<string, string>)[];
  readonly team: readonly (keyof Teamstappen<string, string>)[];
  readonly stap: readonly (keyof Stapoverzicht<string, string>)[];
  readonly terugblik: readonly (keyof Terugblik<string>)[];
  readonly duur: readonly (keyof Duur)[];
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

/** Wat er klaar is van de zaken van deze teams (R-086 van wmo-melding), zonder nummer: de terugblik wijst nooit een zaak aan. */
export interface Afgerond<S extends string> {
  readonly team: string;
  readonly traject: Traject<S>;
}
export interface Afgeronden<S extends string> {
  readonly totBesluit: readonly Afgerond<S>[];
  readonly naBesluit: readonly Afgerond<S>[];
}

/** Per team op naam de stappen; een zaak telt bij het team waar ze nu ligt. */
export const overzichtVan = <S extends string, W extends string>(
  teams: readonly Team[],
  zaken: readonly GeplaatsteZaak<S>[],
  afgerond: Afgeronden<S>,
  /** Van één team, want welke stappen er staan kan van de zaken afhangen. */
  stappen: (aanwezig: ReadonlySet<S>) => readonly S[],
  wachtOp: Readonly<Record<S, W>>,
  peildatum: Kalenderdatum,
): Stappenoverzicht<S, W> => ({
  peildatum,
  terugblikVanaf: terugblikVanaf(peildatum),
  teams: [...teams].sort(opNaamDanId).map(({ id, naam }) => {
    const plekken = zaken.flatMap((z) => (z.team === id && z.begin ? [plekOp(z.begin, peildatum)] : []));
    const van = (delen: readonly Afgerond<S>[]) => delen.flatMap((d) => (d.team === id ? [d.traject] : []));
    const { stappen: duurden, ...terugblik } = terugblikOp(
      van(afgerond.totBesluit),
      van(afgerond.naBesluit),
      wachtOp,
      peildatum,
    );
    // Ook een stap waar nu niets ligt maar die een duur heeft: de dagen tellen mee in het geheel.
    const aanwezig = new Set([
      ...plekken.map((p) => p.stap),
      ...[...duurden].flatMap(([stap, duur]) => (duur === null ? [] : [stap])),
    ]);
    return {
      id,
      naam,
      stappen: vatPlekkenSamen(stappen(aanwezig), wachtOp, plekken).map((s) => ({
        ...s,
        duurde: duurden.get(s.stap) ?? null,
      })),
      terugblik,
    };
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
