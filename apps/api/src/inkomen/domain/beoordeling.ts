// R-063 De volgorde van de beoordeling (docs/context/inkomen/regels.md).
// - B-080 r.o. 4.2 en 4.6 [F]: doen de kosten zich voor, zijn ze noodzakelijk, komen ze voort uit bijzondere omstandigheden, en welk deel kan de inwoner
//   zelf dragen. De vierde vraag is een bedrag: de berekening (R-067).
// - B-092 r.o. 4.7 tot en met 4.9 [F]: met een toevoeging staat alleen de noodzaak in beginsel vast. Het systeem vult daarom geen antwoord in.
// - Is het antwoord op een vraag nee, dan stopt de beoordeling en volgt een afwijzing met die reden. Een nee vraagt altijd een toelichting [P].
// - Te laat aangevraagd is geen afwijzing: de consulent beoordeelt of de omstandigheden een uitzondering vragen (R-064, V-I13).
// Onvolledig opslaan mag. De toelichting is vrije tekst over een inwoner: nooit in een log, nooit in de audit (R-072).

/** De drie vragen in hun vaste volgorde. */
export const VRAGEN = ['kosten', 'noodzaak', 'omstandigheden'] as const;
export type Vraag = (typeof VRAGEN)[number];

/** Alleen als er te laat is aangevraagd: vragen de omstandigheden toch een uitzondering? */
export const ONDERDELEN = [...VRAGEN, 'uitzondering'] as const;
export type Beoordelingsonderdeel = (typeof ONDERDELEN)[number];

export const ANTWOORDEN = ['ja', 'nee'] as const;

export interface Antwoord {
  /** Null zolang de consulent nog geen antwoord gaf. */
  readonly antwoord: (typeof ANTWOORDEN)[number] | null;
  readonly toelichting: string;
}

export type Beoordeling = Readonly<Record<Beoordelingsonderdeel, Antwoord>>;

const OPEN: Antwoord = { antwoord: null, toelichting: '' };

export const LEGE_BEOORDELING: Beoordeling = { kosten: OPEN, noodzaak: OPEN, omstandigheden: OPEN, uitzondering: OPEN };

/** [P] Een grens tegen misbruik, zoals bij Jeugd. */
export const MAX_TOELICHTING = 4000;

export type Beoordelingsfout =
  'nee zonder toelichting' | 'uitzondering zonder toelichting' | 'andere volgorde' | 'toelichting te lang';

export function beoordelingsfout(beoordeling: Beoordeling): Beoordelingsfout | null {
  if (ONDERDELEN.some((o) => beoordeling[o].toelichting.length > MAX_TOELICHTING)) return 'toelichting te lang';
  const zonderToelichting = (o: Beoordelingsonderdeel) => beoordeling[o].toelichting.trim() === '';
  if (VRAGEN.some((v) => beoordeling[v].antwoord === 'nee' && zonderToelichting(v))) return 'nee zonder toelichting';
  if (beoordeling.uitzondering.antwoord !== null && zonderToelichting('uitzondering')) {
    return 'uitzondering zonder toelichting';
  }
  const stopt = VRAGEN.findIndex((v) => beoordeling[v].antwoord !== 'ja');
  return stopt >= 0 && VRAGEN.slice(stopt + 1).some((v) => beoordeling[v].antwoord !== null) ? 'andere volgorde' : null;
}

export type Beoordelingsuitkomst =
  | { readonly uitkomst: 'onvolledig'; readonly ontbreekt: readonly (Beoordelingsonderdeel | 'eigen bijdrage')[] }
  | { readonly uitkomst: 'afwijzen'; readonly wegens: Beoordelingsonderdeel }
  /** Alle vragen zijn ja: wat overblijft is het bedrag (R-067). */
  | { readonly uitkomst: 'rekenen' };

/** Wat er uit de antwoorden volgt. Een voorstel, geen besluit: dat neemt een mens (R-068). */
export function uitkomstVan(
  beoordeling: Beoordeling,
  aanvraag: { readonly eigenBijdrageBekend: boolean; readonly teLaat: boolean },
): Beoordelingsuitkomst {
  for (const onderdeel of aanvraag.teLaat ? ONDERDELEN : VRAGEN) {
    const { antwoord } = beoordeling[onderdeel];
    if (antwoord === null) return { uitkomst: 'onvolledig', ontbreekt: [onderdeel] };
    if (antwoord === 'nee') return { uitkomst: 'afwijzen', wegens: onderdeel };
  }
  return aanvraag.eigenBijdrageBekend
    ? { uitkomst: 'rekenen' }
    : { uitkomst: 'onvolledig', ontbreekt: ['eigen bijdrage'] };
}
