import { sql, type Transaction } from 'kysely';
import type { Schema } from '../../../database/schema.js';

// Na een herstel uit een back-up: moet de persoon de voorkeur voor de kennisgeving opnieuw instellen (KG9; ADR-0031,
// aanvulling 2026-11-14)? Ja, zolang er een markering is bij zijn laatste voorkeur. Beide null telt ook: een
// markering zonder voorkeur, en nog steeds geen voorkeur. Een nieuwe voorkeur is de laatste en heft de markering op.
// Afgeleid, niet gewist (ADR-0029). De laatste voorkeur zoals overal: op tijdstip, dan op ID.
// Gedeeld door de app-rol (GET /portaal/kennisgeving) en de rol kennisgever_<gemeente>; beide lezen alleen.
export async function moetOpnieuwInstellen(trx: Transaction<Schema>, persoon: string): Promise<boolean> {
  const { rows } = await sql<{ opnieuw: boolean }>`
    select exists (
      select 1 from kennisgeving_opnieuw_instellen o
      where o.persoon = ${persoon}
        and o.voorkeur is not distinct from (
          select v.id from kennisgevingvoorkeur v where v.persoon = ${persoon}
          order by v.tijdstip desc, v.id desc limit 1)
    ) as opnieuw`.execute(trx);
  return rows[0]?.opnieuw === true;
}
