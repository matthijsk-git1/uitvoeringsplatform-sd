import { eersteWerkdagVanaf, type GeenWerkdag, geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// R-001 (aanvulling) Wettelijke plangelegenheid (docs/context/wmo-melding/regels.md;
// besluiten-briefing-b.md, vraag 1).
// - B-001, Wmo 2015 art. 2.3.2 lid 2: het college geeft de cliënt binnen zeven dagen na de melding
//   de gelegenheid een persoonlijk plan in te dienen.
// - Vraag 1, optie A: de zeven dagen tellen als de onderzoekstermijn. De meldingsdatum is dag 0
//   (besluit B1); valt de zevende dag op een zaterdag, zondag of feestdag, dan schuift het einde naar
//   de eerstvolgende dag die dat niet is (B-006, Atw art. 1 lid 1; besluit B2).
// - Het is geen uiterste inleverdatum: een later plan wordt nooit geweigerd (R-VB3). Daarom heet het
//   "einde wettelijke plangelegenheid" en zegt de bevestiging "in elk geval tot en met" (R-008).

const ZEVEN_DAGEN = 7;

export interface Plangelegenheid {
  readonly regel: 'R-001';
  readonly meldingsdatum: Kalenderdatum;
  /** Meldingsdatum + 7 dagen, vóór een eventuele verschuiving door de Atw. */
  readonly zevenDagenNaMelding: Kalenderdatum;
  /** Einde wettelijke plangelegenheid: tot en met deze dag. */
  readonly totEnMet: Kalenderdatum;
  /** Waarom het einde verschoof; null als zeven dagen na de melding een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly bronnen: readonly string[];
}

export function bepaalPlangelegenheid(meldingsdatum: Kalenderdatum): Plangelegenheid {
  const zevenDagenNaMelding = plusDagen(meldingsdatum, ZEVEN_DAGEN);
  const reden = geenWerkdagVolgensAtw(zevenDagenNaMelding);
  return {
    regel: 'R-001',
    meldingsdatum,
    zevenDagenNaMelding,
    totEnMet: eersteWerkdagVanaf(zevenDagenNaMelding),
    verschuiving: reden === null ? null : { van: zevenDagenNaMelding, reden },
    bronnen: reden === null ? ['B-001'] : ['B-001', 'B-006'],
  };
}
