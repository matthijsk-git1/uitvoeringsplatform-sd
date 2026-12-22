import { eersteWerkdagVanaf, type GeenWerkdag, geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { formatteerLang, type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// R-038 De beslistermijn voor een aanvraag jeugdhulp (docs/context/jeugd/regels.md).
// - B-007, Awb art. 4:13 lid 2 [F]: zonder wettelijke termijn is een redelijke termijn in ieder geval voorbij als er
//   acht weken na ontvangst geen beschikking is. De Jeugdwet noemt geen termijn (B-024).
// - B-006, Atw art. 1 lid 1 [F]: eindigt de termijn op een zaterdag, zondag of feestdag, dan loopt ze door tot de
//   eerstvolgende dag die dat niet is. Buiten de feestdagentabel een fout (ADR-0015).
// - De dag van ontvangst is dag 0, zoals bij R-001 en R-026: eigen productregel [P].
// Afgeleid, niet opgeslagen. Wachten op de andere ouder of op een document schort niet op.

const ACHT_WEKEN_IN_DAGEN = 56;

export interface Beslistermijn {
  readonly regel: 'R-038';
  readonly datumVanOntvangst: Kalenderdatum;
  /** Datum van ontvangst + 56 dagen, vóór een eventuele verschuiving door de Atw. */
  readonly achtWekenNaOntvangst: Kalenderdatum;
  readonly einddatum: Kalenderdatum;
  /** Waarom het einde verschoof; null als acht weken na ontvangst een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly uitleg: string;
  readonly bronnen: readonly string[];
}

export function bepaalBeslistermijn(datumVanOntvangst: Kalenderdatum): Beslistermijn {
  const achtWekenNaOntvangst = plusDagen(datumVanOntvangst, ACHT_WEKEN_IN_DAGEN);
  const reden = geenWerkdagVolgensAtw(achtWekenNaOntvangst);
  const einddatum = eersteWerkdagVanaf(achtWekenNaOntvangst);
  const begin =
    `De gemeente beslist uiterlijk op ${formatteerLang(einddatum)}: acht weken na de aanvraag van ` +
    formatteerLang(datumVanOntvangst);
  return {
    regel: 'R-038',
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
