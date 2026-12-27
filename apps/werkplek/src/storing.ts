import { useEffect, useState } from 'react';

// Het verzoeknummer van een storing (AUD-009; ADR-0003, aanvulling 2026-12-25). De BFF geeft elk verzoek een nummer, dat ook in de log van de
// BFF en de API staat. Gaat er iets mis dat het scherm niet kan uitleggen, dan toont `App.tsx` dat nummer boven het scherm, zodat
// een medewerker het kan doorgeven. Het scherm zelf zegt wat er niet lukte; dat verandert hier niet.

// 503 hoort er niet bij: dan is de zaak even bezet, en zegt het scherm dat je het zo opnieuw kunt proberen.
const STORING = [500, 502, 504];

interface Storing {
  verzoek: string;
  nummer: string;
}

let laatste: Storing | undefined;
const luisteraars = new Set<(nummer: string | undefined) => void>();

function zet(storing: Storing | undefined) {
  laatste = storing;
  luisteraars.forEach((meld) => meld(storing?.nummer));
}

/** Onthoudt het nummer van een storing, tot hetzelfde verzoek een ander antwoord geeft. Zonder nummer (nginx zelf) blijft alles zoals het is. */
export function volgStoring(methode: string, adres: string, antwoord: Response): void {
  const verzoek = `${methode} ${adres.split('?')[0]}`;
  if (STORING.includes(antwoord.status)) {
    const nummer = antwoord.headers.get('x-verzoeknummer');
    if (nummer !== null) zet({ verzoek, nummer });
  } else if (laatste?.verzoek === verzoek) zet(undefined);
}

export function useStoringsnummer(): string | undefined {
  const [nummer, zetNummer] = useState<string>();
  useEffect(() => {
    luisteraars.add(zetNummer);
    return () => {
      luisteraars.delete(zetNummer);
      laatste = undefined;
    };
  }, []);
  return nummer;
}
