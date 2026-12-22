import { useCallback, useEffect, useState } from 'react';

/**
 * Zet na de volgende render de focus op het element met dit ID, zoals de knop van een regel die na het opnieuw
 * ophalen weer in de lijst staat (WCAG 2.4.3).
 */
export function useFocusNa(): (elementId: string) => void {
  const [doel, zetDoel] = useState<{ elementId: string } | null>(null);
  useEffect(() => {
    if (doel) document.getElementById(doel.elementId)?.focus();
  }, [doel]);
  return useCallback((elementId: string) => zetDoel({ elementId }), []);
}
