import { useEffect, useState } from 'react';
import { volgStoring } from './storing';

// Een verlopen sessie, voor elk scherm op dezelfde manier (AUD-064). Een sessie vervalt na een half uur zonder verzoek, en
// typen is geen verzoek. Elk verzoek aan de API gaat daarom hierlangs: bij een 401 zegt `App.tsx` boven het scherm dat
// opnieuw inloggen nodig is, en bij het eerste verzoek dat weer lukt, verdwijnt dat. Wat het scherm zelf doet met een 401,
// verandert hier niet.

const luisteraars = new Set<(verlopen: boolean) => void>();

/** Krijgt elk verzoek vóór het vertrek, en als het daarom vraagt ook het antwoord; undefined als er geen antwoord kwam. */
type Volger = (methode: string, adres: string) => ((antwoord: Response | undefined) => void) | undefined;
const volgers = new Set<Volger>();

/** Volgt de verzoeken van het scherm, om te tellen of opslaan lukte (`./gebruik.ts`). Geeft terug hoe het weer stopt. */
export function volgVerzoeken(volger: Volger): () => void {
  volgers.add(volger);
  return () => void volgers.delete(volger);
}

/** `fetch` waar het scherm niets van merkt: geen melding over de sessie of een storing, en nooit een fout. */
export const haalStil = (adres: string, init?: RequestInit): Promise<Response | undefined> =>
  fetch(adres, init).catch(() => undefined);

/** `fetch` naar de API, via de BFF. */
export async function haal(adres: string, init?: RequestInit): Promise<Response> {
  const naAfloop = [...volgers].map((volger) => volger(init?.method ?? 'GET', adres));
  const antwoord = await fetch(adres, init).catch((fout: unknown) => {
    naAfloop.forEach((volg) => volg?.(undefined));
    throw fout;
  });
  naAfloop.forEach((volg) => volg?.(antwoord));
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
