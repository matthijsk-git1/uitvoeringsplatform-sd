// De formaten waarop axe de werkplek controleert. Medewerkers werken op een groot scherm, maar 400% vergroten maakt van
// 1280 pixels een venster van 320 (WCAG 1.4.10, AUD-058). De laptop als laatste: op dat formaat gaat de volgende
// toestand verder.
export interface Formaat {
  readonly naam: 'smal' | 'laptop';
  readonly breedte: number;
  readonly hoogte: number;
}

const FORMATEN: readonly Formaat[] = [
  { naam: 'smal', breedte: 320, hoogte: 800 },
  { naam: 'laptop', breedte: 1280, hoogte: 800 },
];

/**
 * Alle formaten, of met precies `laptop` (AXE_FORMATEN) alleen de laptop. Zo draait het cluster (ADR-0021, aanvulling
 * 2026-12-25): de omgevingstest controleert dezelfde schermen al op beide. Elke andere waarde geeft beide (LES-0003).
 */
export function formatenVoor(keuze: string | undefined): readonly Formaat[] {
  return keuze === 'laptop' ? FORMATEN.filter((formaat) => formaat.naam === 'laptop') : FORMATEN;
}
