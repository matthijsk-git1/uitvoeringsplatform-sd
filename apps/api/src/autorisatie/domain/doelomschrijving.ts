// R-005 Wat een doel is, en bij welk domein het hoort (ADR-0024; ADR-0042, optie 3A). Elk domein levert zijn eigen doelen
// in deze vorm; `doel.ts` telt ze op. Eigen productregel [P]; de wettelijke grondslag staat per doel in `grondslag`.

/** De domeinen van het platform. Een team, een rol en een doel horen bij hoogstens één domein (ADR-0042). */
export const DOMEINEN = ['wmo', 'jeugd', 'inkomen'] as const;

export type Domein = (typeof DOMEINEN)[number];

export interface Doelomschrijving {
  readonly code: string;
  /** Het domein waarvoor het doel geldt; null als het doel bij geen domein hoort. */
  readonly domein: Domein | null;
  /** Een bron uit docs/bronnen/bronregister.md, of uitdrukkelijk een eigen productregel. */
  readonly grondslag: string;
  readonly omschrijving: string;
}
