import { useEffect } from 'react';

// Links en uitloggen laden een nieuwe pagina. De browser verzorgt dezelfde bevestiging
// bij teruggaan, herladen en sluiten. Alleen aanmelden zolang er invoer verloren kan gaan.
export function useWaarschuwBijVertrek(wijzigingen: boolean) {
  useEffect(() => {
    if (!wijzigingen) return;
    const waarschuw = (gebeurtenis: BeforeUnloadEvent) => {
      gebeurtenis.preventDefault();
      // Oudere browsers vragen het pas met een `returnValue` die geen undefined is.
      gebeurtenis.returnValue = true;
    };
    window.addEventListener('beforeunload', waarschuw);
    return () => window.removeEventListener('beforeunload', waarschuw);
  }, [wijzigingen]);
}
