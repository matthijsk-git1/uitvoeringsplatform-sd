import type { Domein } from '../../autorisatie/domain/doelomschrijving.js';
import { behandelt, leidt, pastBijDomein, type RolInTeam } from '../../autorisatie/domain/teamrollen.js';

// R-023 Beheer van teams en medewerkers (docs/context/wmo-melding/regels.md). Eigen productregel [P], geen wettelijke
// regel (R-022); ADR-0035, BH1 tot en met BH10 (akkoord Matthijs 2026-12-07). Deterministisch, zonder framework,
// zonder klok of willekeur: het team-ID maakt de use case.

/** Een teamnaam en een weergavenaam zijn 1 tot 200 tekens (R-023; de naam van een medewerker: ADR-0034). */
export const NAAM_MAX = 200;

/**
 * BH4: de beheerder typt het ID van het account in Keycloak over; de API toetst de vorm. [A] Keycloak maakt van elk
 * account-ID een UUID in kleine letters; een andere OIDC-provider (ADR-0004) kan een andere vorm geven, en dan
 * verandert alleen deze toets.
 */
export const MEDEWERKER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * De vaste redenen van een weigering met 422, en met 409 bij `intussen gewijzigd` (R-023, R-074 tot en met R-079; ADR-0028, aanvulling 2026-12-04: de reden als vaste waarde naast
 * de zin). Geen meldingen, aantallen of namen: alleen de reden (BE-I1).
 */
export const BEHEERFOUTEN = [
  'naam ongeldig',
  'al lid',
  'geen lid',
  'medewerker bestaat al',
  'nog werk in dit team',
  'laatste teamleider',
  'rol past niet bij het team',
  'team zonder teamleider',
  'domein staat uit',
  'functie ongeldig',
  'mandaatbesluit ongeldig',
  'dag in het verleden',
  'niets veranderd',
  'geen geplande wijziging',
  'agb-code ongeldig',
  'agb-code bestaat al',
  'naam bestaat al',
  'voorziening al aangevraagd',
  'productcategorie ongeldig',
  'productcode ongeldig',
  'geen product',
  'wijziging eerder gepland',
  'aanbieder gestopt',
  'intussen gewijzigd',
  'dagen buiten de grenzen',
  'wijk vervallen',
  'reden ongeldig',
  'goedkeuring nodig',
  'geen goedkeuring nodig',
  'al een voorstel',
  'al afgehandeld',
  'eigen voorstel',
  'voorstel verlopen',
  'periode ongeldig',
  'beleid ongeldig',
  'bron ongeldig',
  'eigen drempelbedrag te hoog',
] as const;

export type Beheerfout = (typeof BEHEERFOUTEN)[number];

export type Naamtoets =
  { readonly geldig: true; readonly naam: string } | { readonly geldig: false; readonly fout: Beheerfout };

/** R-023: een naam van 1 tot 200 tekens, zonder spaties aan het begin of eind. */
export function toetsNaam(waarde: string): Naamtoets {
  const naam = waarde.trim();
  if (naam.length === 0 || naam.length > NAAM_MAX) return { geldig: false, fout: 'naam ongeldig' };
  return { geldig: true, naam };
}

/** Een lidmaatschap: een medewerker met een rol in een team (R-022). */
export interface Lid {
  readonly medewerker: string;
  readonly rol: RolInTeam;
}

/**
 * R-023: een lidmaatschap toevoegen kan niet als het er al is, en niet met een rol van een ander domein dan het team
 * (ADR-0042; R-041 van jeugd).
 */
export function magLidWorden(nieuw: Lid, leden: readonly Lid[], domein: Domein): Beheerfout | null {
  if (!pastBijDomein(nieuw.rol, domein)) return 'rol past niet bij het team';
  return leden.some((l) => l.medewerker === nieuw.medewerker && l.rol === nieuw.rol) ? 'al lid' : null;
}

/**
 * R-023, BH8: een lidmaatschap eindigt niet als de consulent in dat team meldingen heeft die niet zijn afgerond, en
 * niet als het team dan geen teamleider meer heeft. Een lidmaatschap dat er niet is, eindigt ook niet.
 * `openWerk` telt de zaken in dit team, toegewezen aan deze medewerker, die nog werk zijn, in elk domein (ADR-0042). Bij
 * de Wmo is dat een melding met een status anders dan `afgerond` of met een open taak: een afgeronde melding met een open
 * taak (zoals `retourbericht`) is nog werk (ADR-0038, optie 6A, en aanvulling 2026-12-20).
 */
export function magLidmaatschapEindigen(lid: Lid, leden: readonly Lid[], openWerk: number): Beheerfout | null {
  if (!leden.some((l) => l.medewerker === lid.medewerker && l.rol === lid.rol)) return 'geen lid';
  if (behandelt(lid.rol) && openWerk > 0) return 'nog werk in dit team';
  if (leidt(lid.rol)) {
    const overige = new Set(
      leden.filter((l) => l.rol === lid.rol && l.medewerker !== lid.medewerker).map((l) => l.medewerker),
    );
    if (overige.size === 0) return 'laatste teamleider';
  }
  return null;
}

/**
 * R-023 (AUD-017): welk team de nieuwe zaken van zijn domein krijgt; één team tegelijk, en zaken die er al zijn blijven waar ze zijn.
 * - Zonder teamleider ziet niemand de zaken die er binnenkomen (R-022). De laatste teamleider gaat niet weg, dus daarna blijft het kloppen.
 * - Een domein zonder ontvangend team staat uit: bij Jeugd kan een ouder dan niets aanvragen (R-037 van jeugd). Aanzetten is inrichting
 *   die de gemeente nog niet zelf doet: er hoort meer bij, zoals producten en een mandaat.
 */
export function magNieuweZakenKrijgen(
  leden: readonly Lid[],
  /** Het team dat de nieuwe zaken van dit domein nu krijgt, of null als het domein uit staat. */
  huidig: string | null,
): Beheerfout | null {
  if (huidig === null) return 'domein staat uit';
  return leden.some((l) => leidt(l.rol)) ? null : 'team zonder teamleider';
}

/** Hoeveel wijzigingen de beheerder per team, per ondertekening, per verdeelregel, per signaalgrens en van het aanbod ziet: de nieuwste [P] (AUD-075). De geschiedenis zelf blijft heel. */
export const LAATSTE_WIJZIGINGEN = 20;

/** Wat er aan een team kan veranderen (de view `teamwijziging`, migratie 0077). */
export const SOORTEN_TEAMWIJZIGING = [
  'team aangemaakt',
  'naam gewijzigd',
  'lid toegevoegd',
  'lidmaatschap beeindigd',
  'nieuwe zaken hier',
  'nieuwe zaken elders',
] as const;

export type SoortTeamwijziging = (typeof SOORTEN_TEAMWIJZIGING)[number];
