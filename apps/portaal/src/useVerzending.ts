import { useCallback, useRef, useState } from 'react';

/**
 * Eén verzending tegelijk (RG13: hetzelfde verzoek twee keer is één zaak; AUD-026). Een knop die uit staat, blijft
 * klikbaar (aria-disabled), en `bezig` geldt pas na de volgende render. Daarom bewaakt een ref dat een tweede klik
 * niets stuurt zolang het antwoord op de eerste uitblijft.
 */
export function useVerzending(): { bezig: boolean; verzend: (stuur: () => Promise<void>) => Promise<void> } {
  const loopt = useRef(false);
  const [bezig, zetBezig] = useState(false);
  const verzend = useCallback(async (stuur: () => Promise<void>) => {
    if (loopt.current) return;
    loopt.current = true;
    zetBezig(true);
    try {
      await stuur();
    } finally {
      loopt.current = false;
      zetBezig(false);
    }
  }, []);
  return { bezig, verzend };
}
