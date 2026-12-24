import { useCallback, useEffect, useState } from 'react';

/**
 * Zet na de volgende render de focus op een invoerveld (op ID) of op de eerste keuze van een keuzegroep (op naam). Na de render, want
 * dan staat de fout erbij: een schermlezer leest hem voor als beschrijving van het veld of de groep (WCAG 4.1.3, AUD-057).
 */
export function useFocusOpInvoer(): (id: string) => void {
  const [doel, zetDoel] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (doel === null) return;
    const veld = document.getElementById(doel.id) ?? document.querySelector<HTMLElement>(`input[name="${doel.id}"]`);
    veld?.focus();
  }, [doel]);
  return useCallback((id: string) => zetDoel({ id }), []);
}
