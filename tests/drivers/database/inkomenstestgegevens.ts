import { BeheerInkomenstestgegevens } from '../../dsl/poorten-inkomen.ts';
import { dagInNederland, gemeentecode } from '../context.ts';
import { auditregelsVan } from './jeugdtestgegevens.ts';
import { alsBeheerder } from './testgegevens-via-de-database.ts';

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

export class BeheerInkomenstestgegevensViaDeDatabase extends BeheerInkomenstestgegevens {
  laatAanvragenToe(gemeente: string): Promise<void> {
    return laatAanvragenVoorBijstandToeAlsTestgegeven(gemeente);
  }

  auditOver(gemeente: string, aanvraag: string, wie: string) {
    return auditregelsVan(gemeente, aanvraag, wie);
  }
}
