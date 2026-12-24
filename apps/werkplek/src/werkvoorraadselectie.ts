// Alleen een vaste keuze mag de navigatie naar de zaak en terug overleven. Het fragment gaat
// niet naar de server. De vrije zoektekst blijft uitsluitend in het zoekveld van de werkvoorraad.
export const TERMIJNKEUZES = [
  { waarde: 'alle', label: 'Alle meldingen', anker: '' },
  { waarde: 'verstreken', label: 'Verstreken', anker: '#werkvoorraad-verstreken' },
  { waarde: 'vandaag', label: 'Vandaag', anker: '#werkvoorraad-vandaag' },
  { waarde: 'let op', label: 'Let op', anker: '#werkvoorraad-let-op' },
] as const;

export const STATUSSEN = [
  { waarde: 'nieuw', label: 'Nieuw' },
  { waarde: 'in behandeling', label: 'In behandeling' },
];
export const SOORTEN = [
  { waarde: 'onderzoekstermijn', label: 'Onderzoekstermijn' },
  { waarde: 'beslistermijn', label: 'Beslistermijn' },
];

// Alleen de vaste combinaties zijn geldige terugkeeradressen. Bestaande links blijven geldig.
const alle = { waarde: '', label: '' };
const standaard = { ...TERMIJNKEUZES[0], status: '', soort: '' };
const combinaties = TERMIJNKEUZES.flatMap((keuze) =>
  [alle, ...STATUSSEN].flatMap((status) =>
    [alle, ...SOORTEN].map((soort) => {
      const extra = [status.waarde.replace(' ', '-'), soort.waarde].filter(Boolean);
      const labels = [keuze.anker && keuze.label, status.label, soort.label].filter(Boolean);
      return {
        waarde: keuze.waarde,
        status: status.waarde,
        soort: soort.waarde,
        label: labels.join(' · ') || keuze.label,
        anker: extra.length ? [keuze.anker || '#werkvoorraad', ...extra].join('-') : keuze.anker,
      };
    }),
  ),
);
export type Termijnkeuze = (typeof combinaties)[number];

export function leesTermijnkeuze(anker: string): Termijnkeuze {
  return combinaties.find((k) => k.anker === anker) ?? standaard;
}

export function combineer(waarde: Termijnkeuze['waarde'], status: string, soort: string) {
  return (
    combinaties.find((k) => k.waarde === waarde && k.status === status && k.soort === soort) ?? leesTermijnkeuze('')
  );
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
