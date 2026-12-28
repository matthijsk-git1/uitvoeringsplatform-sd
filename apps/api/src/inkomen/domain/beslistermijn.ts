import { achtWekenNaDeAanvraag } from '../../kalender/domain/acht-weken.js';
import { eersteWerkdagVanaf, geenWerkdagVolgensAtw } from '../../kalender/domain/feestdagen.js';
import { formatteerLang, type Kalenderdatum, plusDagen } from '../../kalender/domain/kalenderdatum.js';

// R-061 De beslistermijn voor een aanvraag bijzondere bijstand (docs/context/inkomen/regels.md).
// - B-091 r.o. 4.3 en 4.4 [F]: de Participatiewet heeft geen eigen termijn, en haast van de inwoner maakt de acht weken niet korter.
// - De termijn begint bij de aanvraag, niet bij een eerdere melding (V-I24).
// - B-007 art. 4:15 lid 1 onder a en B-105 r.o. 3.3 [F]: wacht de gemeente op stukken, dan staat ze stil, en die dagen komen erbij (`aanvulling.ts`).
//   Vraagt de gemeente pas op of na de laatste dag, dan is er niets meer om stil te zetten.

/** De gemeente vroeg om stukken. */
export interface Stilstand {
  readonly gevraagdOp: Kalenderdatum;
  /** Hoeveel dagen de termijn stilstond, tot en met vandaag. */
  readonly dagen: number;
  /** Loopt de termijn weer? */
  readonly voorbij: boolean;
}

export interface Beslistermijn {
  readonly regel: 'R-061';
  /** Staat de termijn nog stil, dan is dit het einde als alles vandaag binnenkwam. */
  readonly einddatum: Kalenderdatum;
  readonly uitleg: string;
  readonly staatStil: boolean;
  readonly bronnen: readonly string[];
}

export function bepaalBeslistermijn(aangevraagdOp: Kalenderdatum, stilstand: Stilstand | null): Beslistermijn {
  const gewoon = achtWekenNaDeAanvraag(aangevraagdOp);
  if (stilstand === null || stilstand.gevraagdOp >= gewoon.einddatum || (stilstand.voorbij && stilstand.dagen === 0)) {
    const { einddatum, uitleg, bronnen } = gewoon;
    return { regel: 'R-061', einddatum, uitleg, staatStil: false, bronnen: ['B-091', ...bronnen] };
  }
  const { dagen, voorbij } = stilstand;
  const einde = plusDagen(gewoon.achtWekenNaOntvangst, dagen);
  const verschoven = geenWerkdagVolgensAtw(einde);
  const einddatum = eersteWerkdagVanaf(einde);
  const uit = {
    regel: 'R-061',
    einddatum,
    staatStil: !voorbij,
    bronnen: ['B-091', 'B-007', 'B-105', ...(verschoven === null ? [] : ['B-006'])],
  } as const;
  if (!voorbij) {
    const vanaf = formatteerLang(plusDagen(stilstand.gevraagdOp, 1));
    return {
      ...uit,
      uitleg:
        `De gemeente wacht op stukken. Daarom staat de termijn om te beslissen stil vanaf ${vanaf}. De dagen waarop de ` +
        'gemeente wacht, komen erbij (Algemene wet bestuursrecht, art. 4:15).',
    };
  }
  const zoveel = dagen === 1 ? '1 dag' : `${dagen} dagen`;
  return {
    ...uit,
    uitleg:
      `De gemeente beslist uiterlijk op ${formatteerLang(einddatum)}: acht weken en ${zoveel} na de aanvraag van ` +
      `${formatteerLang(aangevraagdOp)}${verschoven === null ? '' : ` valt op een ${verschoven.soort}, daarom schuift het einde naar de eerstvolgende werkdag`}. ` +
      `De ${zoveel} ${dagen === 1 ? 'telt' : 'tellen'} erbij, omdat de gemeente zo lang op stukken wachtte ` +
      `(Algemene wet bestuursrecht, art. 4:13 en 4:15${verschoven === null ? '' : '; Algemene termijnenwet, art. 1'}).`,
  };
}
