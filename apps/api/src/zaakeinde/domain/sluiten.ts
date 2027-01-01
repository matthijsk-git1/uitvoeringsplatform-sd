import { type Kalenderdatum, leesKalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import { ZES_WEKEN_IN_DAGEN } from '../../kalender/domain/zes-weken.js';
import { INTREKWEGEN, type Intrekweg } from '../../intrekking/domain/intrekking.js';

// Een zaak sluiten zonder besluit (ADR-0055; R-092 van wmo-aanvraag en R-096 van jeugd). Eigen productregel [P]. Op een aanvraag volgt een
// besluit (B-001 art. 2.3.5 lid 1 en B-024 art. 2.3 lid 1 [F]); daarom een vaste lijst redenen, en geen "overig". Gesloten is afgeleid: de
// laatste rij telt, en heropenen kan altijd.

export const SLUITREDENEN = ['cliënt wil niet verder', 'geen aanvraag gedaan', 'dubbel', 'overleden'] as const;
export type Sluitreden = (typeof SLUITREDENEN)[number];

/** Met een aanvraag is "niet verder" intrekken (R-048), en "geen aanvraag" kan dan niet. */
const ALLEEN_ZONDER_AANVRAAG: readonly Sluitreden[] = ['cliënt wil niet verder', 'geen aanvraag gedaan'];

export const sluitredenenBij = (heeftAanvraag: boolean): readonly Sluitreden[] =>
  SLUITREDENEN.filter((reden) => !heeftAanvraag || !ALLEEN_ZONDER_AANVRAAG.includes(reden));

export interface Sluiting {
  readonly reden: Sluitreden;
  readonly geslotenOp: Kalenderdatum;
  /** Bij `cliënt wil niet verder`: de dag waarop hij dat liet weten, en hoe. Anders null. */
  readonly latenWeten: { readonly dag: Kalenderdatum; readonly weg: Intrekweg } | null;
  /** Bij `dubbel`: het zaaknummer van de zaak die doorloopt. Anders null. */
  readonly andereZaak: string | null;
}

export type Sluitfout =
  | 'onbekende reden van sluiten'
  | 'er is een aanvraag'
  | 'onbekende manier van laten weten'
  | 'dag van laten weten is geen datum'
  | 'dag van laten weten in de toekomst'
  | 'dag van laten weten voor de melding'
  | 'geen verstrekt verslag'
  | 'zes weken nog niet voorbij'
  /** Eén antwoord voor elke zaak waarmee het niet kan: er staat niet bij of zij bestaat of van wie zij is. */
  | 'andere zaak niet gevonden';

export interface Sluitinvoer {
  readonly reden?: string | undefined;
  readonly dag?: string | undefined;
  readonly weg?: string | undefined;
  /** Het zaaknummer van de zaak die doorloopt. */
  readonly andereZaak?: string | undefined;
}

export interface Sluitfeiten {
  readonly heeftAanvraag: boolean;
  readonly ontvangenOp: Kalenderdatum;
  /** De dag waarop het laatste verslag is verstrekt, of null. */
  readonly laatsteVerslagOp: Kalenderdatum | null;
  readonly vandaag: Kalenderdatum;
  /** Alleen bij `dubbel`: is de andere zaak van dezelfde cliënt, loopt zij nog, en is zij niet de zaak zelf? */
  readonly andereZaakLooptDoor: boolean;
}

/** De eerste dag waarop `geen aanvraag gedaan` kan: dag 43 na het laatst verstrekte verslag. */
export const geenAanvraagVanaf = (laatsteVerslagOp: Kalenderdatum): Kalenderdatum =>
  plusDagen(laatsteVerslagOp, ZES_WEKEN_IN_DAGEN + 1);

export const schoonZaaknummer = (invoer: Sluitinvoer): string => invoer.andereZaak?.trim() ?? '';

type Sluittoets =
  { readonly geldig: true; readonly sluiting: Sluiting } | { readonly geldig: false; readonly fout: Sluitfout };

export function toetsSluiting(invoer: Sluitinvoer, feiten: Sluitfeiten): Sluittoets {
  const fout = (f: Sluitfout): Sluittoets => ({ geldig: false, fout: f });
  const { vandaag } = feiten;
  const reden = SLUITREDENEN.find((r) => r === invoer.reden);
  if (reden === undefined) return fout('onbekende reden van sluiten');
  if (!sluitredenenBij(feiten.heeftAanvraag).includes(reden)) return fout('er is een aanvraag');
  const gesloten = (extra: Partial<Pick<Sluiting, 'latenWeten' | 'andereZaak'>> = {}): Sluittoets => ({
    geldig: true,
    sluiting: { reden, geslotenOp: vandaag, latenWeten: null, andereZaak: null, ...extra },
  });
  switch (reden) {
    case 'cliënt wil niet verder': {
      const weg = INTREKWEGEN.find((w) => w === invoer.weg);
      if (weg === undefined) return fout('onbekende manier van laten weten');
      const dag = leesKalenderdatum(invoer.dag);
      if (dag === undefined) return fout('dag van laten weten is geen datum');
      if (dag > vandaag) return fout('dag van laten weten in de toekomst');
      if (dag < feiten.ontvangenOp) return fout('dag van laten weten voor de melding');
      return gesloten({ latenWeten: { dag, weg } });
    }
    case 'geen aanvraag gedaan':
      if (feiten.laatsteVerslagOp === null) return fout('geen verstrekt verslag');
      return vandaag < geenAanvraagVanaf(feiten.laatsteVerslagOp) ? fout('zes weken nog niet voorbij') : gesloten();
    case 'dubbel':
      return feiten.andereZaakLooptDoor
        ? gesloten({ andereZaak: schoonZaaknummer(invoer) })
        : fout('andere zaak niet gevonden');
    case 'overleden':
      return gesloten();
  }
}
