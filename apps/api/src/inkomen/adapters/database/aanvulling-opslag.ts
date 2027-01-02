import type { Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { dagInNederland } from '../../../kalender/domain/dag-in-nederland.js';
import { kalenderdatum } from '../../../kalender/domain/kalenderdatum.js';
import type { Aanvulling, Aanvulverzoek, OntvangenStuk } from '../../domain/aanvulling.js';
import { AANVULSTUKKEN, INKOMENSDOCUMENTSOORTEN } from '../../domain/document.js';
import { uitLijst } from './uit-lijst.js';

// Waar de consulent om vroeg, en wat er binnenkwam (migratie 0095; R-061 en R-063): voor het portaal en voor de medewerkers hetzelfde.
// Een besluit van de Raad waarvan de eigen bijdrage is overgenomen, was er op de dag waarop de gemeente dat feit hoorde. Het antwoord van de partner ook, hoe het ook
// binnenkwam (R-098).

export async function leesAanvullingen(
  trx: Transaction<Schema>,
  aanvragen: readonly string[],
): Promise<ReadonlyMap<string, Aanvulling>> {
  if (aanvragen.length === 0) return new Map();
  const verzoeken = await trx
    .selectFrom('inkomensaanvulling')
    .selectAll()
    .where('aanvraag', 'in', [...aanvragen])
    .execute();
  if (verzoeken.length === 0) return new Map();
  const ids = verzoeken.map((v) => v.aanvraag);
  const documenten = await trx
    .selectFrom('inkomensdocument')
    .select(['aanvraag', 'soort', 'toegevoegd_op'])
    .where('aanvraag', 'in', ids)
    .execute();
  const ontvangsten = await trx.selectFrom('inkomensontvangst').selectAll().where('aanvraag', 'in', ids).execute();
  const overgenomen = await trx
    .selectFrom('inkomensfeit')
    .select(['aanvraag', 'soort', 'bekend_op', 'vastgelegd_op'])
    .where('aanvraag', 'in', ids)
    .where('soort', 'in', ['eigen bijdrage', 'toestemming partner'])
    .execute();

  const stukken: (OntvangenStuk & { readonly aanvraag: string })[] = [
    ...documenten.map((d) => ({
      aanvraag: d.aanvraag,
      soort: uitLijst(INKOMENSDOCUMENTSOORTEN, d.soort),
      ontvangenOp: dagInNederland(d.toegevoegd_op.toISOString()),
      vastgelegdOp: d.toegevoegd_op.toISOString(),
    })),
    ...ontvangsten.map((o) => ({
      aanvraag: o.aanvraag,
      soort: uitLijst(INKOMENSDOCUMENTSOORTEN, o.soort),
      ontvangenOp: kalenderdatum(o.ontvangen_op),
      vastgelegdOp: o.tijdstip.toISOString(),
    })),
    ...overgenomen.map((f) => ({
      aanvraag: f.aanvraag,
      soort: f.soort === 'toestemming partner' ? ('toestemming partner' as const) : ('besluit van de Raad' as const),
      ontvangenOp: kalenderdatum(f.bekend_op),
      vastgelegdOp: f.vastgelegd_op.toISOString(),
    })),
  ];
  return new Map(
    verzoeken.map((v) => [
      v.aanvraag,
      {
        verzoek: {
          stukken: v.stukken.map((soort) => uitLijst(AANVULSTUKKEN, soort)),
          gevraagdOp: kalenderdatum(v.gevraagd_op),
          tijdstip: v.tijdstip.toISOString(),
          uiterlijk: kalenderdatum(v.uiterlijk),
        },
        ontvangen: stukken
          .filter((s) => s.aanvraag === v.aanvraag)
          .map(({ soort, ontvangenOp, vastgelegdOp }) => ({ soort, ontvangenOp, vastgelegdOp })),
      },
    ]),
  );
}

export async function schrijfAanvulverzoek(
  trx: Transaction<Schema>,
  aanvraag: string,
  actor: string,
  { stukken, gevraagdOp, tijdstip, uiterlijk }: Aanvulverzoek,
): Promise<void> {
  await trx
    .insertInto('inkomensaanvulling')
    .values({ aanvraag, stukken: [...stukken], gevraagd_op: gevraagdOp, uiterlijk, actor, tijdstip })
    .execute();
}
