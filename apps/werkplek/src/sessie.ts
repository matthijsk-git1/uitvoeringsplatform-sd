import { useEffect, useState } from 'react';
import { volgStoring } from './storing';

// Een verlopen sessie, voor elk scherm op dezelfde manier (AUD-064). Een sessie vervalt na een half uur zonder verzoek, en
// typen is geen verzoek. Elk verzoek aan de API gaat daarom hierlangs: bij een 401 zegt `App.tsx` boven het scherm dat
// opnieuw inloggen nodig is, en bij het eerste verzoek dat weer lukt, verdwijnt dat. Wat het scherm zelf doet met een 401,
// verandert hier niet.

const luisteraars = new Set<(verlopen: boolean) => void>();

/** `fetch` naar de API, via de BFF. */
export async function haal(adres: string, init?: RequestInit): Promise<Response> {
  const antwoord = await fetch(adres, init);
  volgStoring(init?.method ?? 'GET', adres, antwoord);
  // Een ander antwoord dan 401 kwam langs een geldige sessie, behalve als de BFF of nginx zelf een fout gaf.
  if (antwoord.status === 401) luisteraars.forEach((meld) => meld(true));
  else if (antwoord.ok) luisteraars.forEach((meld) => meld(false));
  return antwoord;
}

export function useSessieVerlopen(): boolean {
  const [verlopen, zetVerlopen] = useState(false);
  useEffect(() => {
    luisteraars.add(zetVerlopen);
    return () => void luisteraars.delete(zetVerlopen);
  }, []);
  return verlopen;
}
