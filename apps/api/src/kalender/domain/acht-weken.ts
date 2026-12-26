import { eersteWerkdagVanaf, type GeenWerkdag, geenWerkdagVolgensAtw } from './feestdagen.js';
import { formatteerLang, type Kalenderdatum, plusDagen } from './kalenderdatum.js';

// De beslistermijn als geen wet een andere noemt, voor elk domein hetzelfde: R-038 (docs/context/jeugd/regels.md) en R-061
// (docs/context/inkomen/regels.md). Dat er geen andere termijn is, staat bij de regel zelf.
// - B-007, Awb art. 4:13 lid 2 [F]: een redelijke termijn is in ieder geval voorbij als er acht weken na ontvangst geen beschikking is.
// - B-006, Atw art. 1 lid 1 [F]: eindigt de termijn op een zaterdag, zondag of feestdag, dan loopt ze door tot de
//   eerstvolgende dag die dat niet is. Buiten de feestdagentabel een fout (ADR-0015).
// - De dag van ontvangst is dag 0, zoals bij R-001 en R-026: eigen productregel [P].
// Afgeleid, niet opgeslagen.

const ACHT_WEKEN_IN_DAGEN = 56;

export interface TermijnVanAchtWeken {
  readonly datumVanOntvangst: Kalenderdatum;
  /** Datum van ontvangst + 56 dagen, vóór een eventuele verschuiving door de Atw. */
  readonly achtWekenNaOntvangst: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  /** Waarom het einde verschoof; null als acht weken na ontvangst een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly uitleg: string;
  readonly bronnen: readonly string[];
}

export function achtWekenNaDeAanvraag(datumVanOntvangst: Kalenderdatum): TermijnVanAchtWeken {
  const achtWekenNaOntvangst = plusDagen(datumVanOntvangst, ACHT_WEKEN_IN_DAGEN);
  const reden = geenWerkdagVolgensAtw(achtWekenNaOntvangst);
  const einddatum = eersteWerkdagVanaf(achtWekenNaOntvangst);
  const begin =
    `De gemeente beslist uiterlijk op ${formatteerLang(einddatum)}: acht weken na de aanvraag van ` +
    formatteerLang(datumVanOntvangst);
  return {
    datumVanOntvangst,
    achtWekenNaOntvangst,
    einddatum,
    verschuiving: reden === null ? null : { van: achtWekenNaOntvangst, reden },
    uitleg:
      reden === null
        ? `${begin} (Algemene wet bestuursrecht, art. 4:13).`
        : `${begin} valt op een ${reden.soort}, daarom schuift het einde naar de eerstvolgende werkdag ` +
          '(Algemene wet bestuursrecht, art. 4:13; Algemene termijnenwet, art. 1).',
    bronnen: reden === null ? ['B-007'] : ['B-007', 'B-006'],
  };
}
