import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { isGelijk } from '../domain/bijstandsberekening.js';
import type { Centen } from '../domain/centen.js';
import { isZelfdeLopende } from '../domain/draagkrachtperiode.js';
import { leesBeoordeling } from './beoordeling-lezen.js';
import { InkomensstandPastNiet } from './inkomensfouten.js';
import type { Inkomensaanvraag } from './inkomensopslag.js';
import type { BewaardeBerekening, Inkomenswerkopslag } from './inkomenswerkopslag.js';
import { personenBij } from './partner.js';
import { type Opgave, rekenMetFeiten, type Rekenpoging } from './rekeninvoer.js';

// R-067 De vastgelegde berekening, en of ze nog klopt met wat er nu bekend is (docs/context/inkomen/regels.md). Alleen lezen: vastleggen doet
// `bijstand-berekenen.ts`.

/** Rekent met wat er nu ligt. Alleen als elke vraag van R-063 met ja is beantwoord: anders is er niets te berekenen. */
export async function rekenNu(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  { andereKosten, eerdereKosten, verlaging }: Opgave,
  vandaag: Kalenderdatum,
): Promise<Rekenpoging | InkomensstandPastNiet> {
  const { buitenDeRoute, uitkomst } = await leesBeoordeling(opslag, aanvraag, vandaag);
  if (buitenDeRoute.length > 0) return new InkomensstandPastNiet('buiten de route');
  if (uitkomst?.uitkomst !== 'rekenen') return new InkomensstandPastNiet('beoordeling niet klaar');
  return rekenMetFeiten(
    aanvraag,
    await opslag.feiten(aanvraag.id),
    await opslag.parameters(),
    await opslag.draagkrachtperioden(personenBij(aanvraag)),
    { andereKosten, eerdereKosten, verlaging },
    vandaag,
  );
}

export interface GelezenBerekening extends BewaardeBerekening {
  readonly verouderd: boolean;
  /** Zie `BerekeningVoorDeConsulent`. */
  readonly draagkrachtNu: Centen | null;
}

/** De laatste vastgelegde berekening, en of wie nu rekent iets anders krijgt. Ook het besluit rust hierop (R-068). */
export async function leesBerekening(
  opslag: Inkomenswerkopslag,
  aanvraag: Inkomensaanvraag,
  vandaag: Kalenderdatum,
): Promise<GelezenBerekening | undefined> {
  const laatste = await opslag.laatsteBerekening(aanvraag.id);
  if (laatste === undefined) return undefined;
  // Een besluit staat vast, en verbruikte zelf draagkracht: opnieuw rekenen zegt dan niets meer. Wat er na het besluit verandert: `bijstand-vervolgen.ts`.
  if ((await opslag.feitBijBesluit(aanvraag.id)) !== undefined)
    return { ...laatste, verouderd: false, draagkrachtNu: null };
  const nu = await rekenNu(opslag, aanvraag, laatste.berekening.invoer, vandaag);
  const kloptNog =
    !(nu instanceof Error) &&
    nu.soort === 'berekend' &&
    nu.feiten.join() === laatste.feiten.join() &&
    isGelijk(nu.berekening, laatste.berekening);
  const draagkrachtNu =
    !(nu instanceof Error) &&
    nu.soort === 'berekend' &&
    !isZelfdeLopende(nu.berekening.lopend, laatste.berekening.lopend)
      ? nu.berekening.draagkrachtNogOver
      : null;
  return { ...laatste, verouderd: !kloptNog, draagkrachtNu };
}
