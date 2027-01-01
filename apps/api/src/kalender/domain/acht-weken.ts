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
  /** Datum van ontvangst + 56 dagen, vóór uitstel en vóór een eventuele verschuiving door de Atw. */
  readonly achtWekenNaOntvangst: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  /** Waarom het einde verschoof; null als acht weken na ontvangst een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly uitleg: string;
  readonly bronnen: readonly string[];
}

export function achtWekenNaDeAanvraag(
  datumVanOntvangst: Kalenderdatum,
  /**
   * Zoveel dagen stond de termijn stil, omdat de aanvrager schriftelijk instemde met uitstel (B-007, Awb art. 4:15 lid 2 onder a [F]). Ze komen bij de
   * acht weken, en pas daarna schuift het einde volgens de Atw.
   */
  dagenUitstel = 0,
): TermijnVanAchtWeken {
  const achtWekenNaOntvangst = plusDagen(datumVanOntvangst, ACHT_WEKEN_IN_DAGEN);
  const einde = plusDagen(achtWekenNaOntvangst, dagenUitstel);
  const reden = geenWerkdagVolgensAtw(einde);
  const einddatum = eersteWerkdagVanaf(einde);
  const zoveel = dagenUitstel === 1 ? '1 dag' : `${dagenUitstel} dagen`;
  const duur = dagenUitstel === 0 ? 'acht weken' : `acht weken en ${zoveel}`;
  const waarom =
    dagenUitstel === 0
      ? ''
      : `. De ${zoveel} ${dagenUitstel === 1 ? 'telt' : 'tellen'} erbij, omdat er schriftelijk is ingestemd met uitstel`;
  const wet = `Algemene wet bestuursrecht, art. 4:13${dagenUitstel === 0 ? '' : ' en 4:15'}`;
  const begin =
    `De gemeente beslist uiterlijk op ${formatteerLang(einddatum)}: ${duur} na de aanvraag van ` +
    formatteerLang(datumVanOntvangst);
  return {
    datumVanOntvangst,
    achtWekenNaOntvangst,
    einddatum,
    verschuiving: reden === null ? null : { van: einde, reden },
    uitleg:
      reden === null
        ? `${begin}${waarom} (${wet}).`
        : `${begin} valt op een ${reden.soort}, daarom schuift het einde naar de eerstvolgende werkdag` +
          `${waarom} (${wet}; Algemene termijnenwet, art. 1).`,
    bronnen: reden === null ? ['B-007'] : ['B-007', 'B-006'],
  };
}
