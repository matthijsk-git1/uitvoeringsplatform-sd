import type { Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';

// R-015 De reactie op het verslag (docs/context/wmo-melding/regels.md; besluiten-briefing-d.md punt 4, 12
// en 20; ADR-0029). Eigen productregel [P]: geen handtekening, maar drie losse antwoorden, per versie.
// "Klopt" zegt alleen dat de weergave klopt; het is geen akkoord met de oplossing en geen aanvraag.
// `niet opgegeven` is iets anders dan `nee`: wie niets zegt over aanvragen, heeft niet afgezien.
//
// R-016 Aanvragen mogelijk: B-001 art. 2.3.2 lid 9 [F]: een aanvraag kan pas na het onderzoek, tenzij het
// onderzoek niet binnen de termijn van lid 1 is uitgevoerd. "Uitgevoerd" is de dag van de eerste
// verstrekking (R-013). Over instemming met de oplossing zegt de wet niets (GC-062).

export const VERSLAG_ANTWOORDEN = ['klopt', 'klopt niet'] as const;
export const OPLOSSING_ANTWOORDEN = ['eens', 'niet eens', 'niet opgegeven'] as const;
export const AANVRAAG_ANTWOORDEN = ['wil aanvragen', 'ziet af', 'niet opgegeven'] as const;

export interface Reactie {
  readonly verslag: (typeof VERSLAG_ANTWOORDEN)[number];
  readonly oplossing: (typeof OPLOSSING_ANTWOORDEN)[number];
  readonly aanvraag: (typeof AANVRAAG_ANTWOORDEN)[number];
}

export interface ReactieInvoer {
  readonly verslag?: string | undefined;
  readonly oplossing?: string | undefined;
  readonly aanvraag?: string | undefined;
}

const kies = <T extends string>(lijst: readonly T[], waarde: string): T | undefined => lijst.find((w) => w === waarde);

export function toetsReactie(
  invoer: ReactieInvoer,
): { readonly geldig: true; readonly reactie: Reactie } | { readonly geldig: false; readonly fout: string } {
  if (invoer.verslag === undefined) return { geldig: false, fout: 'antwoord over het verslag ontbreekt' };
  const verslag = kies(VERSLAG_ANTWOORDEN, invoer.verslag);
  if (verslag === undefined) return { geldig: false, fout: 'onbekend antwoord over het verslag' };
  const oplossing = kies(OPLOSSING_ANTWOORDEN, invoer.oplossing ?? 'niet opgegeven');
  if (oplossing === undefined) return { geldig: false, fout: 'onbekend antwoord over de oplossing' };
  const aanvraag = kies(AANVRAAG_ANTWOORDEN, invoer.aanvraag ?? 'niet opgegeven');
  if (aanvraag === undefined) return { geldig: false, fout: 'onbekend antwoord over de aanvraag' };
  return { geldig: true, reactie: { verslag, oplossing, aanvraag } };
}

export interface AanvragenMogelijk {
  readonly mogelijk: boolean;
  readonly reden: 'onderzoek uitgevoerd' | 'onderzoekstermijn voorbij' | null;
}

export function aanvragenMogelijk(
  onderzoekUitgevoerdOp: Kalenderdatum | null,
  einddatum: Kalenderdatum | null,
  peildatum: Kalenderdatum,
): AanvragenMogelijk {
  if (onderzoekUitgevoerdOp !== null) return { mogelijk: true, reden: 'onderzoek uitgevoerd' };
  if (einddatum !== null && peildatum > einddatum) return { mogelijk: true, reden: 'onderzoekstermijn voorbij' };
  return { mogelijk: false, reden: null };
}
