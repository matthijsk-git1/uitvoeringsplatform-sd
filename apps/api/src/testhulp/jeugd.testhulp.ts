import { type Kysely, sql, type Transaction } from 'kysely';
import type { Schema } from '../database/schema.js';
import { leesBeheerConfiguratie, leesConfiguratie } from '../gemeente/configuratie.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { type GemeenteDatabases, maakPostgresDatabase } from '../gemeente/gemeente-databases.js';
import { JeugdOpslag } from '../jeugd/adapters/database/jeugd-opslag.js';
import { NIET_IN_DE_LIJST } from '../jeugd/adapters/database/raadplegingen-opslag.js';
import * as m0136 from '../database/migraties/0136-jeugd-doorsturen-en-sluiten.js';
import * as m0138 from '../database/migraties/0138-jeugd-verzoek-van-een-aanbieder.js';
import type { Gezagsaanwijzing } from '../personen/adapters/nagebootste-gezagsbron.js';

// Wat een integratietest van Jeugd als beheerrol klaarzet (R-037, R-039 van jeugd; migratie 0045): het Jeugdteam van de
// gemeente, en wat de nagebootste gezagsbron over een testkind zegt. Herhaalbaar: het team kan van een vorige run al bestaan.

export const TESTTEAM_JEUGD = 'jeugd';

export function beheerdatabase(gemeente: string): Kysely<Schema> {
  const configuratie = leesConfiguratie(process.env);
  const beheer = leesBeheerConfiguratie(process.env);
  const verbinding = configuratie.gemeenten.find((g) => g.gemeente === gemeente);
  if (!verbinding) throw new Error(`Geen verbinding voor ${gemeente}`);
  return maakPostgresDatabase(
    {
      host: configuratie.host,
      poort: configuratie.poort,
      database: verbinding.database,
      gebruiker: beheer.gebruiker,
      wachtwoord: beheer.wachtwoord,
    },
    verbinding.gemeente,
  );
}

/** Het Jeugdteam bestaat en is ingesteld als team voor nieuwe aanvragen. */
export async function zetJeugdteam(beheer: Kysely<Schema>): Promise<void> {
  await beheer
    .insertInto('team')
    .values({ id: TESTTEAM_JEUGD, naam: 'Team Jeugd', domein: 'jeugd' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await beheer.updateTable('gemeente_instelling').set({ jeugdteam: TESTTEAM_JEUGD }).execute();
}

/** Wat de bron vanaf nu over dit kind zegt; zonder aanwijzing weer het gezag uit de testset. */
export async function laatGezagsbronZeggen(
  beheer: Kysely<Schema>,
  kind: string,
  zegt?: Pick<Gezagsaanwijzing, 'antwoord' | 'gezagsdragers'> & Partial<Pick<Gezagsaanwijzing, 'inOnderzoek'>>,
): Promise<void> {
  await beheer.transaction().execute(async (trx) => {
    await trx.deleteFrom('nagebootste_gezagsbron_aanwijzing').where('kind', '=', kind).execute();
    if (zegt === undefined) return;
    await sql`insert into nagebootste_gezagsbron_aanwijzing (kind, antwoord, gezagsdragers, in_onderzoek)
      values (${kind}, ${zegt.antwoord}, ${[...zegt.gezagsdragers]}, ${zegt.inOnderzoek ?? false})`.execute(trx);
  });
}

/** Alle tabellen met iets over een aanvraag jeugdhulp, tot en met de laatste migratie. */
const JEUGDTABELLEN = [
  'jeugdbriefopening',
  'jeugdgezagsdrager',
  'jeugdgezagsvraag',
  'jeugdverwijzingstoets',
  'jeugdverzoek',
  'jeugdontvangenbericht',
  'jeugdaanvulontvangst',
  'jeugdaanvulverzoek',
  'jeugdreactie',
  'jeugdreactieverzoek',
  'jeugdbeslisuitstel',
  'jeugddoorsturing',
  'jeugdzaaksluiting',
  'jeugdintrekking',
  'jeugdsluiting',
  'jeugdkennisgeving',
  'jeugdtaakafsluiting',
  'jeugdketen_aanwijzing',
  'jeugdtoewijzingstaak',
  'jeugdretourbericht',
  'jeugdverzendpoging',
  'jeugduitgaandbericht',
  'jeugdaanbiedertoewijzing',
  'jeugdbericht',
  'jeugdbesluit_verzending',
  'jeugdbesluit',
  'jeugdterugsturing',
  'jeugdaanbieding',
  'jeugdbesluitconcept',
  'jeugdwoonplaats',
  'jeugddocumentvrijgave',
  'jeugddocument',
  'jeugdbeoordeling',
  'jeugdblokkade',
  'jeugdandereouder',
  'jeugdoppakking',
  'jeugdtoewijzing',
  'jeugdinstemming',
  'jeugdbevoegdheid',
  'jeugdbetrokkenheid',
  'jeugdaanvraag',
];

/**
 * Alleen in een transactie die teruggaat: een migratie met Jeugdtabellen kan pas terug als er niets in staat. Ook de leden van Inkomen gaan weg, want
 * migratie 0046 kent hun rollen nog niet (0087). De migraties 0138 en 0136 gaan meteen terug: hun views en verwijzingen houden het terugdraaien van de oudere
 * tabellen tegen.
 */
export async function maakJeugdLeeg(trx: Transaction<Schema>): Promise<void> {
  await sql`delete from teamlid where rol like 'jeugd%' or rol like 'inkomens%'`.execute(trx);
  await sql`truncate ${sql.join(JEUGDTABELLEN.map((tabel) => sql.table(tabel)))}`.execute(trx);
  await m0138.down(trx);
  await m0136.down(trx);
}

/**
 * Een aanvraag jeugdhulp `JA-<run>` in een eigen team `jeugd-<run>`, van `ouder-<run>` (Olga) voor `kind-<run>` (Kai, geboren op
 * 2019-05-01). Met een BSN alleen als de test er een nodig heeft.
 */
export async function zetJeugdaanvraagKlaar(
  trx: Kysely<Schema>,
  run: string,
  {
    bsnKind = null,
    bsnOuder = null,
    instemmingPortaalOp = null,
  }: Partial<Record<'bsnKind' | 'bsnOuder' | 'instemmingPortaalOp', string | null>> = {},
): Promise<void> {
  await trx
    .insertInto('team')
    .values({ id: `jeugd-${run}`, naam: 'Proef Jeugd', domein: 'jeugd' })
    .execute();
  /* eslint-disable no-restricted-syntax -- testgegevens als beheerrol; de poort Personenopslag is voor de API zelf */
  await sql`insert into herkomst (id, soort) values (${`h-${run}`}, 'brp')`.execute(trx);
  await sql`insert into persoon (id, bsn, bsn_herkomst, voornamen, achternaam, geboortedatum, gegevens_herkomst) values
    (${`kind-${run}`}, ${bsnKind}, ${bsnKind && `h-${run}`}, 'Kai', 'Synthetisch', '2019-05-01', ${`h-${run}`}),
    (${`ouder-${run}`}, ${bsnOuder}, ${bsnOuder && `h-${run}`}, 'Olga', 'Synthetisch', '1990-01-01', ${`h-${run}`})`.execute(
    trx,
  );
  /* eslint-enable no-restricted-syntax */
  const aanvraag = `JA-${run}`;
  await trx
    .insertInto('jeugdaanvraag')
    .values({
      id: aanvraag,
      team: `jeugd-${run}`,
      weg: 'portaal',
      ontvangen_op: '2027-02-08T09:15:00Z',
      datum_van_ontvangst: '2027-02-08',
      voorziening: 'jeugdhulp-ambulant',
      hulpvraag: 'Synthetische hulpvraag',
      instemming_portaal_op: instemmingPortaalOp,
    })
    .execute();
  for (const [rol, persoon] of [
    ['jeugdige', `kind-${run}`],
    ['aanvrager', `ouder-${run}`],
  ] as const) {
    await trx
      .insertInto('jeugdbetrokkenheid')
      .values({ aanvraag, rol, persoon, koppelgrond: 'bsn', koppelherkomst: `h-${run}` })
      .execute();
  }
}

/** Dezelfde aanvraag, met een leeg concept en een bekendgemaakt besluit: genoeg voor wat naar een besluit verwijst. */
export async function zetJeugdbesluitKlaar(trx: Kysely<Schema>, run: string): Promise<void> {
  await zetJeugdaanvraagKlaar(trx, run);
  const aanvraag = `JA-${run}`;
  const op = '2027-03-15T10:00:00Z';
  await sql`insert into jeugdbesluitconcept (aanvraag, versie, actor, tijdstip) values (${aanvraag}, 1, 'u-proef', ${op})`.execute(
    trx,
  );
  await trx
    .insertInto('jeugdbesluit')
    .values({
      aanvraag,
      concept: 1,
      inhoud: '{}',
      dagtekening: '2027-03-15',
      bekendgemaakt_op: op,
      vastgesteld_door: 'u-proef',
    })
    .execute();
}

/**
 * De auditregels die deze actoren schreven, en die "Wie zag mijn gegevens" bij geen van deze aanvragen vindt (V-J26). Leeg als het klopt. Zo hoort bij elke
 * handeling die een andere test doet ook de controle dat de ouder haar ziet. Een geweigerde of bezette poging telt niet mee: die staat nooit in de lijst, en ze
 * kan een nummer noemen dat niet bestaat. Een regel over een team gaat over geen enkele aanvraag.
 */
export async function nietInDeLijst(
  beheer: Kysely<Schema>,
  databases: GemeenteDatabases,
  gemeente: GemeenteId,
  aanvragen: readonly string[],
  actoren: readonly string[],
): Promise<string[]> {
  const sleutel = (r: { actor: string; handeling: string; objecttype: string; tijdstip: string }) =>
    `${r.tijdstip} ${r.actor} ${r.handeling} ${r.objecttype}`;
  const rijen = await beheer
    .selectFrom('audit')
    .select(['actor', 'handeling', 'objecttype', 'tijdstip'])
    .where('objecttype', '<>', 'team')
    .where('objecttype', 'not in', Object.keys(NIET_IN_DE_LIJST))
    .where('actor', 'in', [...actoren])
    .execute();
  const sporen = await new JeugdOpslag(databases).binnen(gemeente, (opslag) => opslag.sporenBij(aanvragen));
  const gevonden = new Set(sporen.map(sleutel));
  return rijen
    .filter((r) => !/ (geweigerd|bezet)$/.test(r.handeling))
    .map((r) => sleutel({ ...r, tijdstip: new Date(r.tijdstip).toISOString() }))
    .filter((regel) => !gevonden.has(regel));
}
