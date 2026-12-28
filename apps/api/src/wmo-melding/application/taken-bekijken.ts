import type { Doel } from '../../autorisatie/domain/doel.js';
import { toetsDoel } from '../../autorisatie/domain/rol-doel.js';
import type { VorigeConsulent } from '../domain/herverdelen.js';
import type { Retourtaak, Taaksoort } from '../domain/taak.js';
import type { AuditSchrijver, Medewerker, OpenTakenLezer } from './poorten.js';
import { GeenConsulent } from './werkvoorraad-bekijken.js';

const DOEL: Doel = 'onderzoek';

/**
 * Een open taak in "Mijn taken" (W7; ADR-0029, aanvulling 2026-12-05): de soort, de melding en sinds wanneer. De
 * soort is de aanleiding (R-006, R-010, R-017, R-029 voor het teruggestuurde besluit en R-032 voor het retourbericht); de werkplek zegt die in woorden. Geen eigenaar: een open taak is van
 * de consulent aan wie de melding nu is toegewezen, en dat ben jij. Van een mogelijke dubbele persoon niets van de
 * persoon of de kandidaat (besluit 4 in docs/ontwerp/plan-vervolg-in-sporen.md).
 */
export interface MijnTaak {
  readonly id: string;
  readonly soort: Taaksoort;
  readonly melding: string;
  /** Het zaaknummer van de melding (R-051). */
  readonly zaaknummer: string;
  /** Bij een taak `correctieverzoek` het verzoek, anders null. */
  readonly correctieverzoek: string | null;
  /** Bij een taak `retourbericht` de aanleiding en de retourcodes (R-032), anders null. Niets van de cliënt. */
  readonly retourbericht: Retourtaak | null;
  /** Bij een taak `overdracht` van wie de melding kwam (R-010, AUD-067), of null als er nog niemand was. */
  readonly vorigeConsulent: VorigeConsulent | null;
  /** Wanneer de taak ontstond (ISO). */
  readonly sinds: string;
}

/** De vaste velden van een taak in "Mijn taken"; een test bewaakt dat er geen veld bij komt. */
export const MIJN_TAAK_VELDEN = [
  'id',
  'soort',
  'melding',
  'zaaknummer',
  'correctieverzoek',
  'retourbericht',
  'vorigeConsulent',
  'sinds',
] as const satisfies readonly (keyof MijnTaak)[];

export interface MijnTaken {
  readonly taken: readonly MijnTaak[];
}

/**
 * Mijn taken (W7): de open taken van de meldingen die nu aan jou zijn toegewezen, de oudste eerst [P]. Vereist de rol
 * consulent met het doel `onderzoek` (R-005), zoals de werkvoorraad; anders GeenConsulent (403 zonder auditregel,
 * besluit B1). Per getoonde melding één auditregel `raadplegen` met doel `onderzoek` (besluit 5 in
 * docs/ontwerp/plan-vervolg-in-sporen.md, zoals de werkvoorraad, ADR-0015). De toewijzing volgt uit de query.
 */
export class TakenBekijken {
  constructor(
    private readonly lezer: OpenTakenLezer,
    private readonly audit: AuditSchrijver,
  ) {}

  async voor(consulent: Medewerker): Promise<MijnTaken> {
    if (!consulent.rollen.includes('consulent') || !toetsDoel(consulent.rollen, DOEL).toegestaan) {
      throw new GeenConsulent();
    }
    const taken = [...(await this.lezer.openTakenVan(consulent.gemeente, consulent.id))].sort(
      (a, b) => a.sinds.localeCompare(b.sinds) || a.id.localeCompare(b.id),
    );
    for (const melding of new Set(taken.map((t) => t.melding))) {
      await this.audit.schrijf(consulent.gemeente, {
        actor: consulent.id,
        actortype: 'medewerker',
        handeling: 'raadplegen',
        objecttype: 'melding',
        objectId: melding,
        doel: DOEL,
      });
    }
    return {
      taken: taken.map((t) => ({
        id: t.id,
        soort: t.soort,
        melding: t.melding,
        zaaknummer: t.zaaknummer,
        correctieverzoek: t.correctieverzoek,
        retourbericht: t.retourbericht ?? null,
        vorigeConsulent: t.vorigeConsulent ?? null,
        sinds: t.sinds,
      })),
    };
  }
}
