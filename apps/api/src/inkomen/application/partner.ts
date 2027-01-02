import type { Brp } from '../../personen/application/brp.js';
import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type GekoppeldePersoon, koppelOpBsn } from '../../personen/application/koppel-op-bsn.js';
import { type Bsn, isBsn, parseBsn } from '../../personen/domain/koppelen.js';
import type { GemeenteId } from '../../gemeente/gemeente.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { feitenVoorDeBeoordeling } from '../domain/inkomensfeit.js';
import { lopendePeriode, nieuwePeriode, verdeelPerioden } from '../domain/draagkrachtperiode.js';
import type { Huishouden } from '../domain/parameters.js';
import { parameterVoor } from '../domain/parameters.js';
import type { Partnerkeuze } from '../domain/aanvraagformulier.js';
import { type Partnerbelet, PARTNERBELETTEN, type Partnerstand } from '../domain/route.js';
import type { Inkomensaanvraag, Inkomensopslag } from './inkomensopslag.js';

// R-098 en R-099 De partner bij een aanvraag (docs/context/inkomen/regels.md; ADR-0056): hetzelfde voor een aanvraag in het portaal en op papier, en voor wie
// haar daarna behandelt.

/** Wie er bij deze aanvraag horen: de aanvrager, en de partner als die erbij staat. */
export const personenBij = (aanvraag: {
  readonly persoon: string;
  readonly partner: string | null;
}): readonly string[] => (aanvraag.partner === null ? [aanvraag.persoon] : [aanvraag.persoon, aanvraag.partner]);

/** Voor wie de norm en de vermogensgrens gelden. Zonder partner bij de aanvraag rekent het systeem alleen voor een alleenstaande (R-062). */
export const huishoudenBij = (aanvraag: { readonly partner: string | null }): Huishouden =>
  aanvraag.partner === null ? 'alleenstaande' : 'gehuwden';

/** Hoe het met de partner bij de aanvraag staat; null zonder partner. */
export const partnerstand = (
  aanvraag: { readonly partner: string | null },
  tellend: Pick<ReturnType<typeof feitenVoorDeBeoordeling>, 'toestemming partner'>,
): Partnerstand | null =>
  aanvraag.partner === null ? null : { toestemming: tellend['toestemming partner']?.toestemming ?? null };

/** Koppelt de partner op het BSN dat de aanvrager opgaf of dat in de brief staat. `BsnNietBevestigd` als de BRP het niet kent. */
export const koppelPartner = (
  bronnen: { readonly brp: Brp; readonly nieuwId: () => string },
  gemeente: GemeenteId,
  opslag: Inkomensopslag,
  bsn: Bsn,
): Promise<GekoppeldePersoon> => koppelOpBsn(bronnen, gemeente, opslag, { bsn, herkomst: 'invoer' });

export async function geboortedatumVan(opslag: Inkomensopslag, persoon: string): Promise<Kalenderdatum | null> {
  const geboren = (await opslag.personen.wieIs(persoon))?.geboortedatum ?? null;
  return geboren === null ? null : kalenderdatum(geboren);
}

/** Heeft een van deze mensen een lopende draagkrachtperiode alleen of met een ander? Dan telt hetzelfde inkomen misschien al ergens mee (R-099). */
export async function heeftAnderePeriode(
  opslag: Inkomensopslag,
  personen: readonly string[],
  aangevraagdOp: Kalenderdatum,
): Promise<boolean> {
  const duur = parameterVoor(await opslag.parameters(), 'draagkrachtperiode', aangevraagdOp);
  // Zonder die duur is er niet te rekenen; dat blijkt bij de berekening.
  if (duur === null) return false;
  const { andere } = verdeelPerioden(await opslag.draagkrachtperioden(personen), personen);
  return lopendePeriode(andere, nieuwePeriode(aangevraagdOp, duur.waarde)) !== null;
}

/** Waarom er geen partner bij de aanvraag staat, als de inwoner dat opgaf. */
export const beletVan = (partner: Partnerkeuze<object> | undefined): Partnerbelet | undefined =>
  partner === undefined || partner.soort === 'gegevens' ? undefined : partner.soort;

/** Hoort bij de aanvraag die er al is dezelfde partner, of dezelfde reden waarom die er niet bij staat? Voor een herhaald verzoek (ADR-0046). */
export async function isZelfdePartner(
  opslag: Inkomensopslag,
  eerder: Inkomensaanvraag,
  partner: Partnerkeuze<{ readonly bsn: string }> | undefined,
): Promise<boolean> {
  if (partner?.soort === 'gegevens') {
    const persoon = isBsn(partner.bsn) ? (await opslag.personen.metBsn(parseBsn(partner.bsn)))[0]?.id : undefined;
    return persoon !== undefined && persoon === eerder.partner;
  }
  const belet = PARTNERBELETTEN.find((b) => eerder.buitenDeRoute.includes(b));
  return eerder.partner === null && beletVan(partner) === belet;
}
