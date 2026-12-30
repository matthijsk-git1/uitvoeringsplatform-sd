import type { Kysely } from 'kysely';
import type { Domein } from '../autorisatie/domain/doelomschrijving.js';
import type { Schema } from '../database/schema.js';
import type { Ondertekening } from '../ondertekening/domain/ondertekening.js';

/**
 * Legt als beheerrol vast wie er vanaf vandaag ondertekent (R-074). Er verdwijnt nooit een vastlegging: een test zet de vorige terug door haar opnieuw
 * vast te leggen, met wat `leesOndertekening` eerst gaf.
 */
export async function zetOndertekening(
  beheer: Kysely<Schema>,
  domein: Domein,
  { functie, mandaatbesluit }: Ondertekening,
): Promise<void> {
  await beheer.insertInto('ondertekening').values({ domein, functie, mandaatbesluit }).execute();
}

/** Hoeveel besluiten van dit domein er zijn aangeboden en op een antwoord wachten, met welke ondertekening ook (view van migratie 0117). */
export async function aantalAangeboden(beheer: Kysely<Schema>, domein: Domein): Promise<number> {
  const rijen = await beheer
    .selectFrom('aangeboden_ondertekening')
    .select('aantal')
    .where('domein', '=', domein)
    .execute();
  return rijen.reduce((som, { aantal }) => som + aantal, 0);
}
