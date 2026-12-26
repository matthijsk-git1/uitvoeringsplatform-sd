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

/** Het getypte nummer zonder streepje en spaties: 2026-000550, 2026000550 en 2026 000550 geven dezelfde treffer. */
export const zoeksleutel = (nummer: string): string => nummer.replace(/[-\s]/g, '');

/** Een deel van het zaaknummer is genoeg, en de nullen in het midden mogen weg: 2026-550 vindt 2026-000550. */
export function pastBijZoekterm(zaaknummer: string, zoekterm: string): boolean {
  const [jaar = '', volgnummer = ''] = zaaknummer.split('-');
  return [volgnummer, volgnummer.replace(/^0+/, '')].some((n) => (jaar + n).includes(zoekterm));
}
