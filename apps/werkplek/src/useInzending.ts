import { useState } from 'react';

/**
 * De sleutel van wat de medewerker nu verstuurt (ADR-0046): willekeurig, en dezelfde bij elke poging. Zo herkent de API een tweede
 * poging na een verloren antwoord. Alleen in het geheugen van dit scherm. Het scherm vernieuwt hem zodra de inzending er is.
 */
export function useInzending(): readonly [inzending: string, vernieuw: () => void] {
  const [inzending, zetInzending] = useState<string>(() => crypto.randomUUID());
  return [inzending, () => zetInzending(crypto.randomUUID())];
}
