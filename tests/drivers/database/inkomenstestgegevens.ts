import { randomUUID } from 'node:crypto';
import { BeheerInkomenstestgegevens } from '../../dsl/poorten-inkomen.ts';
import { dagInNederland, gemeentecode, idVanTeam, legTeamVast, teamnaam, uniekId } from '../context.ts';
import { auditregelsVan } from './jeugdtestgegevens.ts';
import { alsBeheerder, geefMedewerkerEenNaamAlsTestgegeven, medewerkerId } from './testgegevens-via-de-database.ts';

// Testgegevens van Inkomen (ADR-0016; bijzondere-bijstand-aanvragen.feature), als beheerrol, zoals de testgegevens van de Wmo en Jeugd.

/** Het halve jaar waar deze dag in valt: de landelijke bedragen gelden per half jaar. */
const halfjaarVan = (dag: string) =>
  Number(dag.slice(5, 7)) <= 6
    ? { geldt_van: `${dag.slice(0, 4)}-01-01`, geldt_tot_en_met: `${dag.slice(0, 4)}-06-30` }
    : { geldt_van: `${dag.slice(0, 4)}-07-01`, geldt_tot_en_met: `${dag.slice(0, 4)}-12-31` };

/**
 * Zonder team of zonder vermogensgrens voor vandaag kan niemand aanvragen (R-060 en R-065). De API leest de echte klok (ADR-0015) en
 * `infra/normen/inkomen.json` kent alleen de eerste helft van 2027. Geldt er niets, dan komt er voor dit halve jaar een rij bij die
 * zegt dat ze een testgegeven is. Herhaalbaar; het team en de rij blijven staan, want een bedrag gaat nooit weg (ADR-0048).
 */
export async function laatAanvragenVoorBijstandToeAlsTestgegeven(gemeente: string): Promise<void> {
  const db = alsBeheerder(gemeentecode(gemeente));
  await db
    .insertInto('team')
    .values({ id: 'inkomen', naam: 'Team Inkomen', domein: 'inkomen' })
    .onConflict((c) => c.column('id').doNothing())
    .execute();
  await db.updateTable('gemeente_instelling').set({ inkomensteam: 'inkomen' }).execute();
  // De stand op de eerste dag van de maand telt (R-065).
  const peildag = `${dagInNederland().slice(0, 7)}-01`;
  const grens = { naam: 'vermogensgrens alleenstaande', niveau: 'landelijk', eenheid: 'centen' } as const;
  const geldt = await db
    .selectFrom('parameter')
    .select('id')
    .where('naam', '=', grens.naam)
    .where('geldt_van', '<=', peildag)
    .where('geldt_tot_en_met', '>=', peildag)
    .executeTakeFirst();
  if (geldt !== undefined) return;
  await db
    .insertInto('parameter')
    .values({
      ...grens,
      waarde: 826_500,
      ...halfjaarVan(peildag),
      bron: 'testgegeven, geen landelijk bedrag',
    })
    .execute();
}

/**
 * Een team van Inkomen van deze run met een teamleider en consulenten, en één aanvraag voor bijzondere bijstand die nog aan niemand is
 * toegewezen (R-060 en R-072), voor de toegankelijkheidscheck van de werkplek. De inwoner is een verzonnen persoon zonder BSN. Als beheerrol in
 * één transactie, met vaste datums en zonder auditregel, zoals `zetJeugdaanvraagKlaarAlsTestgegeven`; het document heeft geen inhoud in de
 * objectopslag. Geeft het ID van de aanvraag.
 */
export async function zetBijstandsaanvraagKlaarAlsTestgegeven(
  team: string,
  gemeente: string,
  leden: Readonly<Record<string, 'inkomensteamleider' | 'inkomensconsulent'>>,
): Promise<string> {
  legTeamVast(team, gemeente);
  const id = idVanTeam(team);
  const aanvraag = uniekId('IA-axe');
  const [herkomst, persoon, document] = [randomUUID(), randomUUID(), randomUUID()];
  const teamleden = await Promise.all(
    Object.entries(leden).map(async ([naam, rol]) => ({ team: id, medewerker: await medewerkerId(naam), rol })),
  );
  const op = '2026-11-02T09:15:00.000Z';
  const dag = '2026-11-02';
  const feit = { bedrag: null, getoonde_grens: null, leefvorm: null, geldt_vanaf: dag };
  await alsBeheerder(gemeentecode(gemeente))
    .transaction()
    .execute(async (trx) => {
      await trx
        .insertInto('team')
        .values({ id, naam: teamnaam(team), domein: 'inkomen' })
        .execute();
      await trx.insertInto('teamlid').values(teamleden).execute();
      await trx.insertInto('herkomst').values({ id: herkomst, soort: 'invoer' }).execute();
      await trx
        .insertInto('persoon')
        .values({
          id: persoon,
          voornamen: 'Nora',
          achternaam: 'Synthetisch',
          geboortedatum: '1992-06-15',
          gegevens_herkomst: herkomst,
        })
        .execute();
      await trx
        .insertInto('inkomensaanvraag')
        .values({
          id: aanvraag,
          team: id,
          weg: 'portaal',
          kostensoort: 'eigen bijdrage rechtsbijstand',
          ontvangen_op: op,
          datum_van_ontvangst: dag,
          persoon,
          koppelgrond: 'gelijk BSN',
          koppelherkomst: herkomst,
          buiten_de_route: ['niet alleenstaand'],
          instemming_portaal_op: op,
        })
        .execute();
      await trx
        .insertInto('inkomensfeit')
        .values(
          [
            { ...feit, soort: 'leefvorm', leefvorm: 'met partner' },
            { ...feit, soort: 'inkomen', bedrag: 144_805, geldt_vanaf: '2026-10-01' },
            { ...feit, soort: 'vermogen', getoonde_grens: 826_500 },
          ].map((f, i) => ({
            ...f,
            aanvraag,
            volgnummer: i + 1,
            bekend_op: dag,
            vervangt: null,
            herkomst: 'inwoner',
            vastgelegd_door: persoon,
            vastgelegd_op: op,
          })),
        )
        .execute();
      await trx
        .insertInto('inkomensdocument')
        .values({
          id: document,
          aanvraag,
          soort: 'besluit van de Raad',
          mediatype: 'application/pdf',
          grootte: 9,
          sha256: '0'.repeat(64),
          objectsleutel: document,
          objectversie: 'v1',
          herkomst: 'inwoner',
          toegevoegd_door: persoon,
          toegevoegd_op: op,
        })
        .execute();
    });
  for (const naam of Object.keys(leden)) await geefMedewerkerEenNaamAlsTestgegeven(naam, `${naam} Synthetisch`);
  return aanvraag;
}

export class BeheerInkomenstestgegevensViaDeDatabase extends BeheerInkomenstestgegevens {
  laatAanvragenToe(gemeente: string): Promise<void> {
    return laatAanvragenVoorBijstandToeAlsTestgegeven(gemeente);
  }

  auditOver(gemeente: string, aanvraag: string, wie: string) {
    return auditregelsVan(gemeente, aanvraag, wie);
  }
}
