import { useState } from 'react';

/**
 * De sleutel van dit formulier (RG13; ADR-0046): willekeurig, en dezelfde bij elke poging. Zo herkent de API een tweede poging na
 * een verloren antwoord, en komt er geen tweede zaak. Alleen in het geheugen van dit scherm: niet in het adres en niet in de
 * browseropslag. Een nieuw formulier krijgt een nieuwe; blijft het formulier na het versturen staan, dan vernieuwt het scherm hem.
 */
export function useInzending(): readonly [inzending: string, vernieuw: () => void] {
  const [inzending, zetInzending] = useState<string>(() => crypto.randomUUID());
  return [inzending, () => zetInzending(crypto.randomUUID())];
}
