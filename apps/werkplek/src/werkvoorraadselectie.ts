// Alleen een vaste keuze mag de navigatie naar de zaak en terug overleven. Het fragment gaat
// niet naar de server. De vrije zoektekst blijft uitsluitend in het zoekveld van de werkvoorraad.
export const TERMIJNKEUZES = [
  { waarde: 'alle', label: 'Alle meldingen', anker: '' },
  { waarde: 'verstreken', label: 'Verstreken', anker: '#werkvoorraad-verstreken' },
  { waarde: 'vandaag', label: 'Vandaag', anker: '#werkvoorraad-vandaag' },
  { waarde: 'let op', label: 'Let op', anker: '#werkvoorraad-let-op' },
] as const;

export type Termijnkeuze = (typeof TERMIJNKEUZES)[number];

export function leesTermijnkeuze(anker: string): Termijnkeuze {
  return TERMIJNKEUZES.find((k) => k.anker === anker) ?? TERMIJNKEUZES[0];
}

/** Ook met de terugknop van de browser naar de eerdere selectie, zonder een stap per wijziging. */
export function onthoudTermijnkeuze(keuze: Termijnkeuze) {
  const adres = new URL(window.location.href);
  adres.hash = keuze.anker;
  window.history.replaceState(window.history.state, '', adres);
}

/** Zoek zoals in het voorbeeld van het designsysteem. M-550, m550 en M 550 geven dezelfde treffer. */
export function zoeksleutel(nummer: string) {
  return nummer.toUpperCase().replace(/[-\s]/g, '');
}
