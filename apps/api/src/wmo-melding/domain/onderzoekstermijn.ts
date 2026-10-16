import { type GeenWerkdag, geenWerkdagVolgensAtw } from './feestdagen.js';
import { type Kalenderdatum, formatteerLang, plusDagen } from './kalenderdatum.js';

// R-001 Onderzoekstermijn (docs/context/wmo-melding/regels.md).
// - B-001, Wmo 2015 art. 2.3.2 lid 1: uiterlijk binnen zes weken na de melding.
// - Besluit B1: de meldingsdatum is dag 0; het einde is 42 kalenderdagen later.
// - Besluit B2, B-006 Atw art. 1 lid 1: valt het einde op een zaterdag, zondag of feestdag,
//   dan eindigt de termijn op de eerstvolgende dag die dat niet is.
// - Geen opschorting (besluit B3 open; voorlopig niet in het systeem).

const ZES_WEKEN_IN_DAGEN = 42;

export interface Onderzoekstermijn {
  readonly regel: 'R-001';
  readonly meldingsdatum: Kalenderdatum;
  /** Meldingsdatum + 42 dagen, vóór een eventuele verschuiving door de Atw. */
  readonly zesWekenNaMelding: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  /** Waarom het einde verschoof; null als zes weken na de melding een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly uitleg: string;
  readonly bronnen: readonly string[];
}

export function bepaalOnderzoekstermijn(meldingsdatum: Kalenderdatum): Onderzoekstermijn {
  const zesWekenNaMelding = plusDagen(meldingsdatum, ZES_WEKEN_IN_DAGEN);
  const reden = geenWerkdagVolgensAtw(zesWekenNaMelding);

  let einddatum = zesWekenNaMelding;
  while (geenWerkdagVolgensAtw(einddatum) !== null) {
    einddatum = plusDagen(einddatum, 1);
  }

  const melding = formatteerLang(meldingsdatum);
  const einde = formatteerLang(einddatum);

  if (reden === null) {
    return {
      regel: 'R-001',
      meldingsdatum,
      zesWekenNaMelding,
      einddatum,
      verschuiving: null,
      uitleg: `Het onderzoek moet uiterlijk op ${einde} klaar zijn: zes weken na de melding van ${melding} (Wmo 2015, art. 2.3.2).`,
      bronnen: ['B-001'],
    };
  }

  return {
    regel: 'R-001',
    meldingsdatum,
    zesWekenNaMelding,
    einddatum,
    verschuiving: { van: zesWekenNaMelding, reden },
    uitleg:
      `Het onderzoek moet uiterlijk op ${einde} klaar zijn: zes weken na de melding van ${melding} ` +
      `valt op een ${reden.soort}, daarom schuift het einde naar de eerstvolgende werkdag ` +
      '(Wmo 2015, art. 2.3.2; Algemene termijnenwet, art. 1).',
    bronnen: ['B-001', 'B-006'],
  };
}
