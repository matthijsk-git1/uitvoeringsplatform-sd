// R-033 Het versturen van een bericht uit de wachtrij, en R-032 het retourbericht dat erbij hoort
// (docs/context/wmo-aanvraag/regels.md; ADR-0038, optie 2A en 4A). Voor Jeugd dezelfde rekenregels, in R-045
// (docs/context/jeugd/regels.md); daarom gedeeld (ADR-0044, optie 1A).
// - [P] De stand van een bericht wordt afgeleid uit de pogingen en het retourbericht; er is geen kolom voor.
// - [P] R-033: na een transportfout biedt de verzender hetzelfde bericht opnieuw aan, na een wachttijd. [A] Vijf
//   minuten, zoals de kennisgever (ADR-0031); geen bron.
// - [F] B-002 IV028: per heenbericht precies één retourbericht. [P] Een retourbericht telt alleen als het de
//   identificatie en de dagtekening van het eigen bericht noemt (dreigingsmodel ketenbericht.md, KB-S2).
// - [F] B-002 OP286: een afgekeurd bericht geldt als niet verzonden.
// - [P] Een poging staat vast voordat het bericht weggaat, met de uitkomst `onbekend` (AUD-044). Valt het opslaan daarna uit, dan blijft
//   dat zo: de aanbieder kan het bericht hebben. Ze telt als een poging zonder aanname: na de wachttijd gaat hetzelfde bericht opnieuw.
// Het domein leest de klok niet: het tijdstip komt binnen als parameter.

/** Wat er van een aanbieding terugkwam. */
export type UitkomstAanbieding = 'aangenomen' | 'transportfout';
export const UITKOMSTEN_POGING = ['aangenomen', 'transportfout', 'onbekend'] as const satisfies readonly (
  UitkomstAanbieding | 'onbekend'
)[];
export type UitkomstPoging = (typeof UITKOMSTEN_POGING)[number];

export interface Verzendpoging {
  readonly uitkomst: UitkomstPoging;
  /** ISO-tijdstip. */
  readonly tijdstip: string;
}

export const UITKOMSTEN_RETOUR = ['goedgekeurd', 'afgekeurd'] as const;
export type UitkomstRetour = (typeof UITKOMSTEN_RETOUR)[number];

/** De afgeleide stand van een bericht in de wachtrij (ADR-0038, optie 2A). */
export type Berichtstand = 'te versturen' | 'wacht op retour' | UitkomstRetour;

/** [A] Zoveel seconden na een transportfout biedt de verzender het bericht opnieuw aan. */
export const OPNIEUW_NA_TRANSPORTFOUT_SECONDEN = 300;

export function standVan(
  pogingen: readonly Verzendpoging[],
  retour: { readonly uitkomst: UitkomstRetour } | undefined,
): Berichtstand {
  if (retour !== undefined) return retour.uitkomst;
  return pogingen.some((p) => p.uitkomst === 'aangenomen') ? 'wacht op retour' : 'te versturen';
}

/**
 * Mag de verzender het bericht nu aanbieden? Niet als het al is aangenomen, en na een transportfout pas na de
 * wachttijd.
 */
export function aanDeBeurt(
  pogingen: readonly Verzendpoging[],
  nu: string,
  opnieuwNaSeconden: number = OPNIEUW_NA_TRANSPORTFOUT_SECONDEN,
): boolean {
  if (pogingen.some((p) => p.uitkomst === 'aangenomen')) return false;
  const tijd = Date.parse(nu);
  return pogingen.every((p) => Date.parse(p.tijdstip) + opnieuwNaSeconden * 1000 <= tijd);
}

/** Een transportfout van vóór dit tijdstip houdt een nieuwe poging niet meer tegen (voor de wachtrij). */
export function opnieuwAlsTransportfoutVoor(
  nu: string,
  opnieuwNaSeconden: number = OPNIEUW_NA_TRANSPORTFOUT_SECONDEN,
): string {
  return new Date(Date.parse(nu) - opnieuwNaSeconden * 1000).toISOString();
}

/** Het volgnummer van de volgende poging bij een bericht; de eerste is 1. */
export function volgendVolgnummer(pogingen: readonly Verzendpoging[]): number {
  return pogingen.length + 1;
}

/** Hoort dit retourbericht bij dit bericht? Het neemt de identificatie en de dagtekening van het heenbericht over. */
export function retourPastBij(
  bericht: { readonly identificatie: string; readonly dagtekening: string },
  retour: { readonly identificatie: string; readonly dagtekening: string },
): boolean {
  return retour.identificatie === bericht.identificatie && retour.dagtekening === bericht.dagtekening;
}
