import type { Transaction } from 'kysely';
import type { Domein } from '../../../autorisatie/domain/doelomschrijving.js';
import { TEAMROLLEN_PER_DOMEIN } from '../../../autorisatie/domain/teamrollen.js';
import type { Schema } from '../../../database/schema.js';

// De teams waar een zaak heen kan, voor elk domein dezelfde vraag (R-010 van wmo-melding, R-041 van jeugd; AUD-017): alleen teams van
// het eigen domein, met of ze een teamleider hebben. Alleen het ID en de naam van het team, niets over de leden.

const teamsVan = (trx: Transaction<Schema>, domein: Domein) =>
  trx
    .selectFrom('team as t')
    .select((eb) => [
      't.id',
      't.naam',
      eb
        .exists(
          eb
            .selectFrom('teamlid as l')
            .select('l.team')
            .whereRef('l.team', '=', 't.id')
            .where('l.rol', '=', TEAMROLLEN_PER_DOMEIN[domein].leidt),
        )
        .as('geleid'),
    ])
    .where('t.domein', '=', domein);

export async function teamsMetTeamleider(
  trx: Transaction<Schema>,
  domein: Domein,
): Promise<{ readonly id: string; readonly naam: string }[]> {
  const teams = await teamsVan(trx, domein).execute();
  return teams.filter((t) => Boolean(t.geleid)).map(({ id, naam }) => ({ id, naam }));
}

export async function teamVanDomein(
  trx: Transaction<Schema>,
  domein: Domein,
  id: string,
): Promise<{ readonly id: string; readonly heeftTeamleider: boolean } | undefined> {
  const team = await teamsVan(trx, domein).where('t.id', '=', id).executeTakeFirst();
  return team && { id: team.id, heeftTeamleider: Boolean(team.geleid) };
}
