import { randomUUID } from 'node:crypto';
import { sql, type Transaction } from 'kysely';
import { type BewaardeTabel, zetTerug } from './herstel-gedeeld.js';

// Geen betaling gaat twee keer weg door een herstel (R-069 in docs/context/inkomen/regels.md; ADR-0049, "Na een herstel"; V-I10, V-I21).
//
// 1. Het betaaljournaal groeit alleen, zoals de verklaringen van vernietiging. Wat de back-up niet heeft, komt erbij: ook een betaling waarvan het besluit, of de
//    hele aanvraag, er niet meer is.
// 2. In dezelfde transactie komt er een `betaalstop`. Zolang die er staat, biedt het betaalproces voor deze gemeente niets aan. Een mens zet het betalen weer aan.
//
// Kende de database de back-up niet (AUD-005), dan weet niemand wat er na de back-up is betaald. Dat staat bij de stop. Het betalen kan dan pas aan als het
// betaalproces de betalingen uit het financiële systeem heeft gelezen, en een mens van elke gevonden betaling zei bij welke aanvraag ze hoort (migratie 0106).

/** De tabellen op volgorde: een verwijzing volgt op waar ze naar wijst. */
const JOURNAAL = [
  { tabel: 'betaalopdracht', bewaard: 'betaalopdracht_bewaard', sleutel: ['kenmerk'] },
  { tabel: 'betaalrekening', bewaard: 'betaalrekening_bewaard', sleutel: ['kenmerk', 'volgnummer'] },
  { tabel: 'betaalvrijgave', bewaard: 'betaalvrijgave_bewaard', sleutel: ['kenmerk', 'rekening'] },
  { tabel: 'betaalpoging', bewaard: 'betaalpoging_bewaard', sleutel: ['kenmerk', 'nummer'] },
  { tabel: 'betaalantwoord', bewaard: 'betaalantwoord_bewaard', sleutel: ['kenmerk', 'volgnummer'] },
  { tabel: 'betaalbeslissing', bewaard: 'betaalbeslissing_bewaard', sleutel: ['kenmerk', 'poging'] },
  { tabel: 'betaalafhandeling', bewaard: 'betaalafhandeling_bewaard', sleutel: ['kenmerk'] },
  { tabel: 'betaalstop', bewaard: 'betaalstop_bewaard', sleutel: ['id'] },
  { tabel: 'betaalvergelijking', bewaard: 'betaalvergelijking_bewaard', sleutel: ['stop', 'kenmerk'] },
  { tabel: 'betaling_nagegaan', bewaard: 'betaling_nagegaan_bewaard', sleutel: ['stop', 'kenmerk'] },
  { tabel: 'betaallijst', bewaard: 'betaallijst_bewaard', sleutel: ['stop'] },
  { tabel: 'gevonden_betaling', bewaard: 'gevonden_betaling_bewaard', sleutel: ['kenmerk'] },
  { tabel: 'gevonden_betaling_uitkomst', bewaard: 'gevonden_betaling_uitkomst_bewaard', sleutel: ['kenmerk'] },
  { tabel: 'betaalhervatting', bewaard: 'betaalhervatting_bewaard', sleutel: ['stop'] },
] as const satisfies readonly BewaardeTabel[];

/** Een ander rekeningnummer van na de back-up, voor een aanvraag die er nog is: anders gaat een volgende betaling naar het oude. */
const REKENING = {
  tabel: 'inkomensrekening',
  bewaard: 'inkomensrekening_bewaard',
  sleutel: ['aanvraag', 'volgnummer'],
} as const satisfies BewaardeTabel;

export interface BetalingenUitkomst {
  /** Betaalopdrachten van na de back-up, teruggezet. */
  readonly opdrachten: number;
  /** Onwaar als de database de back-up niet kende: dan zijn de betalingen van na de back-up niet bekend. */
  readonly journaalBekend: boolean;
}

/** Vóór het schema weggaat. Wie een betaling vastlegt, schrijft in dezelfde transactie een auditregel, en wacht dus op de lock op de audit. */
export async function bewaarBetalingen(trx: Transaction<unknown>): Promise<void> {
  for (const { tabel, bewaard } of [...JOURNAAL, REKENING]) {
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tabelnamen (JOURNAAL en REKENING), als identifier gequote
    const [bron, kopie] = [sql.id('public', tabel), sql.id(bewaard)];
    await sql`create temp table ${kopie} on commit drop as select * from ${bron}`.execute(trx);
  }
}

/** Na het terugzetten en migreren, en vóór de auditregels van na de back-up terug zijn. */
export async function zetBetalingenTerug(trx: Transaction<unknown>, opvolger: boolean): Promise<BetalingenUitkomst> {
  await sql`delete from pg_temp.inkomensrekening_bewaard b
    where not exists (select 1 from public.inkomensaanvraag a where a.id = b.aanvraag)`.execute(trx);
  let opdrachten = 0;
  for (const tabel of [...JOURNAAL, REKENING]) {
    // De triggers toetsen een nieuwe handeling. Dit zijn oude, en het besluit kan weg zijn.
    // nosemgrep: scripts.ci.semgrep.regels.kysely-sql-zonder-parameters -- vaste tabelnamen (JOURNAAL en REKENING), als identifier gequote
    const naam = sql.id('public', tabel.tabel);
    await sql`alter table ${naam} disable trigger user`.execute(trx);
    const aantal = await zetTerug(trx, tabel);
    await sql`alter table ${naam} enable trigger user`.execute(trx);
    if (tabel.tabel === 'betaalopdracht') opdrachten = aantal;
  }
  await sql`insert into public.betaalstop (id, journaal_bekend, sinds, begonnen_op, actor)
    values (${`BS-${randomUUID()}`}, ${opvolger}, (select max(tijdstip) from public.audit), clock_timestamp(), current_user)`.execute(
    trx,
  );
  return { opdrachten, journaalBekend: opvolger };
}
