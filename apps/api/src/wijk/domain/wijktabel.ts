import { type Kalenderdatum, plusMaanden } from '../../kalender/domain/kalenderdatum.js';

// De tabel van het CBS voor één gemeente (R-081, B-108), en wat er verandert als ze een eerdere vervangt.

export interface Adresregel {
  readonly postcode: string;
  readonly huisnummer: number;
  readonly wijkcode: string;
  readonly buurtcode: string;
}

export interface Wijk {
  readonly code: string;
  readonly naam: string;
}

export interface Wijktabel {
  readonly peildatum: Kalenderdatum;
  readonly adressen: readonly Adresregel[];
  readonly wijken: readonly Wijk[];
}

/** Wat er nu staat; een vervallen wijk hoort niet meer bij de tabel. */
export interface StaandeWijktabel {
  /** De peildatum van de laatste keer inlezen; null als dat nog nooit gebeurde. */
  readonly peildatum: Kalenderdatum | null;
  readonly adressen: readonly Adresregel[];
  readonly wijken: readonly (Wijk & { readonly vervallen: boolean })[];
}

/** [P] Het CBS geeft elk jaar een nieuwe tabel, met peildatum 1 augustus (B-108). Vanaf vijftien maanden is er dus een nieuwere. */
export const VEROUDERD_NA_MAANDEN = 15;

export const isVerouderd = (peildatum: Kalenderdatum, vandaag: Kalenderdatum): boolean =>
  plusMaanden(peildatum, VEROUDERD_NA_MAANDEN) <= vandaag;

export interface Wijktabelverschil {
  readonly nieuweWijken: readonly Wijk[];
  /** Een wijk met een andere naam dan er stond. */
  readonly andereNaam: readonly (Wijk & { readonly was: string })[];
  readonly vervallenWijken: readonly Wijk[];
  readonly adressenErbij: number;
  readonly adressenWeg: number;
  /** Adressen die in een andere wijk of buurt liggen dan er stond. */
  readonly adressenAnders: number;
}

const sleutel = (a: Adresregel) => `${a.postcode} ${a.huisnummer}`;
const plek = (a: Adresregel) => `${a.wijkcode} ${a.buurtcode}`;

export function vergelijk(staand: StaandeWijktabel, nieuw: Wijktabel): Wijktabelverschil {
  const stond = new Map(staand.wijken.map((w) => [w.code, w]));
  const komt = new Set(nieuw.wijken.map((w) => w.code));
  const adressen = new Map(staand.adressen.map((a) => [sleutel(a), plek(a)]));
  let gebleven = 0;
  let anders = 0;
  for (const adres of nieuw.adressen) {
    const was = adressen.get(sleutel(adres));
    if (was === undefined) continue;
    gebleven += 1;
    if (was !== plek(adres)) anders += 1;
  }
  return {
    // Een wijk die vervallen was en terugkomt, telt weer als nieuw.
    nieuweWijken: nieuw.wijken.filter((w) => stond.get(w.code)?.vervallen !== false),
    andereNaam: nieuw.wijken.flatMap((w) => {
      const was = stond.get(w.code);
      return was !== undefined && !was.vervallen && was.naam !== w.naam ? [{ ...w, was: was.naam }] : [];
    }),
    vervallenWijken: staand.wijken
      .filter((w) => !w.vervallen && !komt.has(w.code))
      .map(({ code, naam }) => ({ code, naam })),
    adressenErbij: nieuw.adressen.length - gebleven,
    adressenWeg: staand.adressen.length - gebleven,
    adressenAnders: anders,
  };
}

/** Verandert er iets? Een nieuwe peildatum met precies dezelfde inhoud telt ook: dan is de tabel weer actueel. */
export const isHetzelfde = (staand: StaandeWijktabel, nieuw: Wijktabel, verschil: Wijktabelverschil): boolean =>
  staand.peildatum === nieuw.peildatum &&
  verschil.nieuweWijken.length + verschil.andereNaam.length + verschil.vervallenWijken.length === 0 &&
  verschil.adressenErbij + verschil.adressenWeg + verschil.adressenAnders === 0;
