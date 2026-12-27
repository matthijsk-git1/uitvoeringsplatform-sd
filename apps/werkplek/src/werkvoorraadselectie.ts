import { WACHT_OP } from './bff/werkvoorraad';
import { wachtOpKeuzes } from './Lijstdelen';

// Alleen een vaste keuze mag de navigatie naar de zaak en terug overleven. Het fragment gaat
// niet naar de server. De vrije zoektekst blijft uitsluitend in het zoekveld van de werkvoorraad.
export const TERMIJNKEUZES = [
  { waarde: 'alle', label: 'Alle meldingen', anker: '' },
  { waarde: 'verstreken', label: 'Verstreken', anker: '#werkvoorraad-verstreken' },
  { waarde: 'vandaag', label: 'Vandaag', anker: '#werkvoorraad-vandaag' },
  { waarde: 'let op', label: 'Let op', anker: '#werkvoorraad-let-op' },
] as const;

/** Het anker op een link vanuit de lijst Afgerond: zo leidt de zaak daarheen terug. */
export const AFGEROND_ANKER = '#afgerond';

export const STATUSSEN = [
  { waarde: 'nieuw', label: 'Nieuw' },
  { waarde: 'in behandeling', label: 'In behandeling' },
];
export const SOORTEN = [
  { waarde: 'onderzoekstermijn', label: 'Onderzoekstermijn' },
  { waarde: 'beslistermijn', label: 'Beslistermijn' },
];
/** Een eigen melding heeft een consulent, dus ze wacht nooit op de teamleider (R-004). */
export const WACHT_OP_KEUZES = wachtOpKeuzes(
  WACHT_OP.filter((w) => w !== 'teamleider'),
  true,
);

// Alleen de vaste combinaties zijn geldige terugkeeradressen. Bestaande links blijven geldig.
const alle = { waarde: '', label: '' };
const standaard = { ...TERMIJNKEUZES[0], status: '', soort: '', wachtOp: '' };
const combinaties = TERMIJNKEUZES.flatMap((keuze) =>
  [alle, ...STATUSSEN].flatMap((status) =>
    [alle, ...SOORTEN].flatMap((soort) =>
      [alle, ...WACHT_OP_KEUZES].map((wie) => {
        const extra = [status.waarde.replace(' ', '-'), soort.waarde, wie.waarde && `wacht-op-${wie.waarde}`].filter(
          Boolean,
        );
        const labels = [
          keuze.anker && keuze.label,
          status.label,
          soort.label,
          wie.label && `Wacht op ${wie.label.toLowerCase()}`,
        ].filter(Boolean);
        return {
          waarde: keuze.waarde,
          status: status.waarde,
          soort: soort.waarde,
          wachtOp: wie.waarde,
          label: labels.join(' · ') || keuze.label,
          anker: extra.length ? [keuze.anker || '#werkvoorraad', ...extra].join('-') : keuze.anker,
        };
      }),
    ),
  ),
);
export type Termijnkeuze = (typeof combinaties)[number];

export function leesTermijnkeuze(anker: string): Termijnkeuze {
  return combinaties.find((k) => k.anker === anker) ?? standaard;
}

/** De filters van een keuze; samen bepalen ze het anker. */
export type Filters = Pick<Termijnkeuze, 'waarde' | 'status' | 'soort' | 'wachtOp'>;

export const combineer = ({ waarde, status, soort, wachtOp }: Filters): Termijnkeuze =>
  combinaties.find((k) => k.waarde === waarde && k.status === status && k.soort === soort && k.wachtOp === wachtOp) ??
  standaard;

/** Ook met de terugknop van de browser naar de eerdere selectie, zonder een stap per wijziging. */
export function onthoudTermijnkeuze(keuze: Termijnkeuze) {
  const adres = new URL(window.location.href);
  adres.hash = keuze.anker;
  window.history.replaceState(window.history.state, '', adres);
}
