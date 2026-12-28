import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import { dagInNederland, gemeentecode, uniekId } from '../context.ts';
import { alsBeheerder } from './testgegevens-via-de-database.ts';

// Een dossier bijzondere bijstand van jaren geleden (R-073 van inkomen; ADR-0041): vijf jaar wachten kan een test niet, en de API leest de echte klok (ADR-0015).

/** Langer dan de vijf jaar van een geweigerde inkomensvoorziening (B-052, 8.2). */
const JAREN_GELEDEN = 6;

/** Het dossier is uitgezonderd van vernietigen tot en met deze dag (V-I35), zonder dat een teamleider dat via het scherm deed. */
export async function zetUitzonderingKlaarAlsTestgegeven(
  gemeente: string,
  aanvraag: string,
  einddatum: string,
): Promise<void> {
  await sql`
    insert into inkomensvernietigingsoordeel (aanvraag, oordeel, gesloten_op, geen_bezwaar, reden, einddatum, actor, tijdstip)
    select aanvraag, 'uitzondering', gesloten_op, false, 'Er loopt een klacht', ${einddatum}::date, 'u-testgegeven', now()
    from gesloten_inkomensdossier where aanvraag = ${aanvraag}`.execute(alsBeheerder(gemeentecode(gemeente)));
}

/**
 * Een afgewezen aanvraag, bekendgemaakt en gesloten, met alle datums zes jaar terug, als beheerrol in één transactie. Een afwijzing om de kosten: die vraagt
 * geen berekening en geen betaling. De inwoner is een verzonnen persoon zonder BSN, dus geen testinwoner (LES-0011). Heeft de gemeente voor een afwijzing nog
 * geen bewaartermijn, dan komt die erbij; ze blijft staan. Geeft het ID van de aanvraag.
 */
export async function zetOudBijstandsdossierKlaarAlsTestgegeven(
  gemeente: string,
  team: string,
  /** Een andere naam voor een tweede dossier in dezelfde run. */
  naam = 'IA-oud',
): Promise<string> {
  const id = uniekId(naam);
  const [persoon, herkomst, medewerker] = [randomUUID(), randomUUID(), 'u-testgegeven'];
  const vandaag = dagInNederland();
  // De eerste van de maand bestaat elk jaar; een maand later is bezwaar nog niet voorbij, dus sluit het dossier na drie maanden.
  const eerste = `${Number(vandaag.slice(0, 4)) - JAREN_GELEDEN}-${vandaag.slice(5, 7)}-01`;
  const dag = sql`${eerste}::date`;
  const op = sql`${`${eerste}T10:00:00Z`}::timestamptz`;
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await sql`
        insert into bewaarcategorie (nummer, omschrijving, bewaartermijn_jaren, grondslag, resultaat, domein)
        select '8.2', 'Uitkering of inkomensvoorziening geweigerd', 5, 'Selectielijst gemeenten 2020, 8.2', 'afgewezen', 'inkomen'
        where not exists (select from bewaarcategorie where domein = 'inkomen' and resultaat = 'afgewezen')`.execute(
        trx,
      );
      await sql`insert into herkomst (id, soort) values (${herkomst}, 'invoer')`.execute(trx);
      await sql`
        insert into persoon (id, achternaam, gegevens_herkomst) values (${persoon}, 'Synthetisch', ${herkomst})`.execute(
        trx,
      );
      await sql`
        insert into inkomensaanvraag (id, team, weg, kostensoort, ontvangen_op, datum_van_ontvangst, persoon, koppelgrond, koppelherkomst, buiten_de_route,
          instemming_portaal_op)
        values (${id}, ${team}, 'portaal', 'eigen bijdrage rechtsbijstand', ${op}, ${dag}, ${persoon}, 'gelijk BSN', ${herkomst}, '{}', null)`.execute(
        trx,
      );
      await sql`
        insert into inkomensfeit (aanvraag, volgnummer, soort, leefvorm, geldt_vanaf, bekend_op, herkomst, vastgelegd_door, vastgelegd_op)
        values (${id}, 1, 'leefvorm', 'alleen', ${dag}, ${dag}, 'inwoner', ${persoon}, ${op})`.execute(trx);
      await sql`
        insert into inkomensbeoordeling (aanvraag, versie, kosten, kosten_toelichting, noodzaak_toelichting, omstandigheden_toelichting,
          uitzondering_toelichting, actor, tijdstip)
        values (${id}, 1, 'nee', 'Synthetisch', '', '', '', ${medewerker}, ${op})`.execute(trx);
      await sql`
        insert into inkomensbesluitconcept (aanvraag, volgnummer, versie, soort, grond, beoordeling, feit, motivering, actor, tijdstip)
        values (${id}, 1, 1, 'afwijzing', 'kosten', 1, 1, 'Synthetisch', ${medewerker}, ${op})`.execute(trx);
      await sql`
        insert into inkomensaanbieding (aanvraag, volgnummer, versie, functie, mandaatbesluit, actor, tijdstip)
        values (${id}, 1, 1, 'Synthetisch', 'Synthetisch', ${medewerker}, ${op})`.execute(trx);
      await sql`
        insert into inkomensbesluit (aanvraag, volgnummer, versie, soort, kenmerk, dagtekening, tekst, vastgesteld_door, vastgesteld_op, programmaversie, rol)
        values (${id}, 1, 1, 'afwijzing', 'B-' || ${eerste.slice(0, 4)} || '-' || lpad(nextval('inkomensbesluitkenmerk_reeks')::text, 6, '0'), ${dag},
          '{"synthetisch": true}', 'u-testgegeven-2', ${op}, 'testgegeven', 'inkomensbesluitvormer')`.execute(trx);
      await sql`
        insert into inkomensbekendmaking (aanvraag, volgnummer, kanaal, bekendgemaakt_op, bezwaar_tot, actor, tijdstip)
        values (${id}, 1, 'post', ${dag}, ${dag} + 42, ${medewerker}, ${op})`.execute(trx);
      await sql`
        insert into inkomenssluiting (aanvraag, volgnummer, feit, actor, tijdstip)
        values (${id}, 1, 1, ${medewerker}, ${op} + interval '3 months')`.execute(trx);
    });
  return id;
}

/** Of de aanvraag er nog is, buiten de API om. */
export async function bestaatBijstandsdossier(gemeente: string, aanvraag: string): Promise<boolean> {
  const rij = await alsBeheerder(gemeentecode(gemeente))
    .selectFrom('inkomensaanvraag')
    .select('id')
    .where('id', '=', aanvraag)
    .executeTakeFirst();
  return rij !== undefined;
}
