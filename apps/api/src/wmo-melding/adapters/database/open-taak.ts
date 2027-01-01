import { type ExpressionBuilder, sql } from 'kysely';
import type { Schema } from '../../../database/schema.js';
import { TAAKSOORTEN } from '../../domain/taak.js';
import { nietStilgelegd } from './zaakeinde.js';

/**
 * Is een nieuwere overdracht niet in de plaats van deze taak gekomen (R-010, AUD-067; ADR-0029, aanvulling 2026-12-25)? Dezelfde volgorde als
 * de lijsten: het moment van ontstaan, dan het ID. In het domein: `zonderVervallenOverdracht`.
 */
export const nietVervallen = (eb: ExpressionBuilder<Schema, 'taak'>) =>
  eb.or([
    eb('taak.soort', '<>', 'overdracht'),
    eb.not(
      eb.exists(
        eb
          .selectFrom('taak as nieuwer')
          .select('nieuwer.id')
          .whereRef('nieuwer.melding', '=', 'taak.melding')
          .where('nieuwer.soort', '=', 'overdracht')
          .where(sql<boolean>`(nieuwer.aangemaakt, nieuwer.id) > (taak.aangemaakt, taak.id)`),
      ),
    ),
  ]);

/** Heeft de melding een open taak? Die telt ook bij een afgeronde melding (ADR-0038, optie 6A), en bij een gesloten zaak als ze na het sluiten ontstond. */
export const heeftOpenTaak = (eb: ExpressionBuilder<Schema, 'melding'>) =>
  eb.exists(
    eb
      .selectFrom('taak')
      .leftJoin('taakafhandeling', 'taakafhandeling.taak', 'taak.id')
      .select('taak.id')
      .whereRef('taak.melding', '=', 'melding.id')
      .where('taakafhandeling.taak', 'is', null)
      .where('taak.soort', 'in', TAAKSOORTEN)
      .where(nietVervallen)
      .where(nietStilgelegd),
  );
