import { eersteWerkdagVanaf, type GeenWerkdag, geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { type Kalenderdatum, formatteerLang, plusDagen } from '../../kalender/domain/kalenderdatum.js';
import type { Stilstand } from '../../afwijzen/domain/aanvulling.js';
import { stilgestaan, uitlegStilstand } from '../../afwijzen/domain/stilstand.js';
import type { Uitstelperiode } from '../../afwijzen/domain/uitstel.js';

// R-026 De beslistermijn (docs/context/wmo-aanvraag/regels.md).
// - B-001, Wmo 2015 art. 2.3.5 lid 2 [F]: de beschikking binnen twee weken na ontvangst van de aanvraag.
// - Besluit 3 [P], dezelfde telwijze als R-001: de aanvraagdatum is dag 0; het einde is 14 kalenderdagen later.
// - B-006, Atw art. 1 lid 1 [F]: valt het einde op een zaterdag, zondag of feestdag, dan eindigt de termijn op de
//   eerstvolgende dag die dat niet is. Dezelfde feestdagentabel als R-001; buiten de tabel een fout (ADR-0015).
// - Atw art. 2 (minstens twee werkdagen in de termijn) is niet gebouwd [A]: bij veertien dagen is dat nooit
//   beslissend; beslistermijn.test.ts loopt elke aanvraagdatum in de jaren van de tabel na.
// - B-007, Awb art. 4:15 lid 2 onder a [F]: de termijn staat stil gedurende het uitstel waarmee de aanvrager schriftelijk instemde (R-089), en
//   lid 1 onder a [F]: terwijl de gemeente op een aanvulling wacht (R-090). Die dagen komen bij de veertien, en pas daarna schuift het einde volgens
//   de Atw. Een andere opschorting is er niet (besluit 3; B3).

const TWEE_WEKEN_IN_DAGEN = 14;

export interface Beslistermijn {
  readonly regel: 'R-026';
  readonly aanvraagdatum: Kalenderdatum;
  /** Aanvraagdatum + 14 dagen, vóór de dagen stilstand en vóór een eventuele verschuiving door de Atw. */
  readonly tweeWekenNaAanvraag: Kalenderdatum;
  /** Hoeveel dagen erbij komen door uitstel (R-089) of een aanvulling (R-090); alleen als dat er zijn. */
  readonly dagenStilstand?: number;
  /** Null zolang de termijn stilstaat, omdat de gemeente op een aanvulling wacht (R-090). */
  readonly einddatum: Kalenderdatum | null;
  /** Waarom het einde verschoof; null als twee weken na de aanvraag een werkdag is. */
  readonly verschuiving: { readonly van: Kalenderdatum; readonly reden: GeenWerkdag } | null;
  readonly uitleg: string;
  readonly bronnen: readonly string[];
}

type Uitstel = readonly Pick<Uitstelperiode, 'eersteDag' | 'laatsteDag'>[];

export function bepaalBeslistermijn(
  aanvraagdatum: Kalenderdatum,
  uitstel?: Uitstel,
): Beslistermijn & { readonly einddatum: Kalenderdatum };
export function bepaalBeslistermijn(
  aanvraagdatum: Kalenderdatum,
  uitstel: Uitstel,
  aanvulling: Stilstand | null,
): Beslistermijn;
export function bepaalBeslistermijn(
  aanvraagdatum: Kalenderdatum,
  uitstel: Uitstel = [],
  aanvulling: Stilstand | null = null,
): Beslistermijn {
  const tweeWekenNaAanvraag = plusDagen(aanvraagdatum, TWEE_WEKEN_IN_DAGEN);
  const stil = stilgestaan(uitstel, aanvulling, (dagen) => eersteWerkdagVanaf(plusDagen(tweeWekenNaAanvraag, dagen)));
  if (stil.stilVanaf !== null) {
    return {
      regel: 'R-026',
      aanvraagdatum,
      tweeWekenNaAanvraag,
      einddatum: null,
      verschuiving: null,
      uitleg: uitlegStilstand(stil.stilVanaf),
      bronnen: ['B-001', 'B-007'],
    };
  }
  const extra = stil.dagen;
  const einde = plusDagen(tweeWekenNaAanvraag, extra);
  const reden = geenWerkdagVolgensAtw(einde);
  const einddatum = eersteWerkdagVanaf(einde);

  const zoveel = extra === 1 ? '1 dag' : `${extra} dagen`;
  const duur = extra === 0 ? 'twee weken' : `twee weken en ${zoveel}`;
  const verschoven =
    reden === null
      ? ''
      : ` valt op een ${reden.soort}, daarom schuift het einde naar de eerstvolgende werkdag${extra === 0 ? '' : '.'}`;
  const waarom =
    extra === 0
      ? ''
      : `${reden === null ? '.' : ''} De ${zoveel} ${extra === 1 ? 'telt' : 'tellen'} erbij, omdat ${stil.omdat}`;
  const wetten = [
    'Wmo 2015, art. 2.3.5 lid 2',
    ...(extra === 0 ? [] : ['Algemene wet bestuursrecht, art. 4:15']),
    ...(reden === null ? [] : ['Algemene termijnenwet, art. 1']),
  ];

  return {
    regel: 'R-026',
    aanvraagdatum,
    tweeWekenNaAanvraag,
    ...(extra === 0 ? {} : { dagenStilstand: extra }),
    einddatum,
    verschuiving: reden === null ? null : { van: einde, reden },
    uitleg:
      `De gemeente beslist uiterlijk op ${formatteerLang(einddatum)}: ${duur} na de aanvraag van ` +
      `${formatteerLang(aanvraagdatum)}${verschoven}${waarom} (${wetten.join('; ')}).`,
    bronnen: ['B-001', ...(extra === 0 ? [] : ['B-007']), ...(reden === null ? [] : ['B-006'])],
  };
}

export interface BinnenBeslistermijn {
  readonly regel: 'R-026';
  readonly binnenTermijn: boolean;
}

/**
 * Is de beschikking binnen de beslistermijn bekendgemaakt? De dag van bekendmaken (R-030) ligt op of vóór het einde.
 * Afgeleid, niet opgeslagen; geen dwangsom en geen vlag (R-026; concept-case GC-154).
 */
export function binnenBeslistermijn(dagVanBekendmaken: Kalenderdatum, einddatum: Kalenderdatum): BinnenBeslistermijn {
  return { regel: 'R-026', binnenTermijn: dagVanBekendmaken <= einddatum };
}
