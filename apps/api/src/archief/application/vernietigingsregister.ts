import type { GemeenteId } from '../../gemeente/gemeente.js';

// Het vernietigingsregister (R-036; ADR-0041, aanvulling 2026-12-24; AUD-038): een kopie van alle verklaringen van
// vernietiging van één gemeente, met de lijst van objecten die nog weg moeten, buiten de database van die gemeente. Is de
// database weg en gaat een oudere back-up terug in een nieuwe, dan weet alleen dit register wat er vernietigd is.
//
// Vóór een run staat het register op onvolledig, erna op volledig. Zo ziet een herstel ook dat een run begon en het
// register daarna niet bijkwam. Twee runs tegelijk schrijven om de beurt, zodat de laatste niets van de eerste mist. [A] Dat een
// run nog bezig is terwijl een andere het register op volledig zet, komt niet voor: een mens start het commando (optie 6A).
//
// De verklaring heeft geen naam, BSN of adres (ADR-0041). De oordelen gaan niet mee: de reden van een uitzondering is
// vrije tekst en kan over een inwoner gaan.

/** Een verklaring met de namen van de kolommen, en elk tijdstip zoals postgres het schrijft: er gaat geen deel verloren. */
export interface Registerverklaring {
  readonly zaak: string;
  readonly domein: string;
  readonly categorie: string;
  readonly omschrijving: string;
  readonly bewaartermijn_jaren: number | null;
  readonly bewaartermijn_weken: number | null;
  readonly grondslag: string;
  readonly laatste_wijziging: string;
  readonly vroegste_dag: string;
  readonly aanleiding: string;
  readonly akkoord_door: string;
  readonly akkoord_op: string;
  readonly vernietigd_op: string;
  readonly systeem: string;
  readonly versie: string;
  readonly wijze: string;
  readonly aantal_documenten: number;
  readonly objecten_verwijderd_op: string | null;
}

export interface Registerstand {
  readonly verklaringen: readonly Registerverklaring[];
  readonly objecten: readonly { readonly zaak: string; readonly objectsleutel: string }[];
}

export interface Vernietigingsregister extends Registerstand {
  readonly gemeente: string;
  readonly geschrevenOp: string;
  /** Onwaar zolang een run bezig is; blijft dat staan, dan kan het register een vernietigde zaak missen. */
  readonly volledig: boolean;
}

export interface Registerbron {
  /**
   * Doet `werk` terwijl geen ander commando het register van deze gemeente bijwerkt. `lees` geeft alle verklaringen en
   * wachtende objecten in de database, op dat moment.
   */
  omDeBeurt<T>(gemeente: GemeenteId, werk: (lees: () => Promise<Registerstand>) => Promise<T>): Promise<T>;
}

export interface Registeropslag {
  /** Het laatst geschreven register, of undefined als er geen is. */
  lees(gemeente: GemeenteId): Promise<Vernietigingsregister | undefined>;
  schrijf(register: Vernietigingsregister): Promise<void>;
}

/** Het register kent zaken die de database niet kent: de database is niet de opvolger van de vorige. */
export class RegisterKentMeer extends Error {
  override name = 'RegisterKentMeer';
  constructor(readonly aantal: number) {
    super(
      `het vernietigingsregister kent ${aantal} ${aantal === 1 ? 'verklaring' : 'verklaringen'} die de database niet kent; ` +
        'herstel eerst een back-up',
    );
  }
}

export class RegisterVanAndereGemeente extends Error {
  override name = 'RegisterVanAndereGemeente';
  constructor() {
    super('het vernietigingsregister is van een andere gemeente');
  }
}

export class Registreren {
  readonly #bron: Registerbron;
  readonly #opslag: Registeropslag;
  readonly #nu: () => string;

  constructor(bron: Registerbron, opslag: Registeropslag, nu: () => string) {
    this.#bron = bron;
    this.#opslag = opslag;
    this.#nu = nu;
  }

  /** Vóór er iets vernietigd wordt: lukt dit niet, dan hoort de run niet te beginnen. */
  async begin(gemeente: GemeenteId): Promise<void> {
    await this.#schrijf(gemeente, false);
  }

  /** Na de run, ook als er iets misging: het register krijgt wat er nu in de database staat. */
  async rondAf(gemeente: GemeenteId): Promise<{ readonly verklaringen: number; readonly objecten: number }> {
    const { verklaringen, objecten } = await this.#schrijf(gemeente, true);
    return { verklaringen: verklaringen.length, objecten: objecten.length };
  }

  async #schrijf(gemeente: GemeenteId, volledig: boolean): Promise<Registerstand> {
    return this.#bron.omDeBeurt(gemeente, async (lees) => {
      const vorige = await this.#opslag.lees(gemeente);
      const { verklaringen, objecten } = await lees();
      if (vorige !== undefined) {
        if (vorige.gemeente !== gemeente) throw new RegisterVanAndereGemeente();
        const bekend = new Set(verklaringen.map((v) => v.zaak));
        const onbekend = vorige.verklaringen.filter((v) => !bekend.has(v.zaak));
        if (onbekend.length > 0) throw new RegisterKentMeer(onbekend.length);
      }
      await this.#opslag.schrijf({ gemeente, geschrevenOp: this.#nu(), volledig, verklaringen, objecten });
      return { verklaringen, objecten };
    });
  }
}

export interface Registeroordeel {
  /** Wat het herstel kan gebruiken, ook als het onvolledig is. */
  readonly register?: Vernietigingsregister;
  /** Waarom het register niet genoeg is; de zin gaat verder na "het vernietigingsregister". */
  readonly gebrek?: string;
}

/** Is dit register genoeg voor een herstel uit een back-up met deze verklaringen? */
export function beoordeelRegister(
  gemeente: GemeenteId,
  register: Vernietigingsregister | undefined,
  zakenInBackUp: readonly string[],
): Registeroordeel {
  if (register === undefined) return { gebrek: 'ontbreekt' };
  if (register.gemeente !== gemeente) return { gebrek: 'is van een andere gemeente' };
  if (!register.volledig) return { register, gebrek: 'is onvolledig: een run is begonnen en niet afgerond' };
  const bekend = new Set(register.verklaringen.map((v) => v.zaak));
  if (zakenInBackUp.some((zaak) => !bekend.has(zaak))) {
    return { register, gebrek: 'is onvolledig: het mist een verklaring die wel in de back-up staat' };
  }
  return { register };
}
