import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { inkomensmaand } from './aanvraagformulier.js';
import type { Aanvulverzoek } from './aanvulling.js';
import type { Inkomensdocumentsoort } from './document.js';

// R-063 De brief waarin de gemeente om stukken vraagt (docs/context/inkomen/regels.md). Ze staat in het portaal, of de consulent stuurt haar per post.
// - B-007 art. 4:5 lid 1 onder c [F]: de gemeente mag een aanvraag niet behandelen als er na de termijn nog te weinig is; de brief zegt dat vooraf.
// - Heeft de Raad nog niet beslist, dan stelt de gemeente de aanvraag daarom niet buiten behandeling [P] (V-I25).
// - De omschrijving van de rechtszaak mag weg (B-020 art. 5 lid 1 onder c [F]; P1).

export interface Aanvulbrief {
  readonly regel: 'R-063';
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  readonly stukken: readonly { readonly soort: Inkomensdocumentsoort; readonly uitleg: string }[];
  /** Alinea's onder de stukken. */
  readonly uitleg: readonly string[];
  readonly bronnen: readonly string[];
}

const WEGLAKKEN = 'De omschrijving van uw rechtszaak mag u onleesbaar maken.';

/** Wat de inwoner stuurt; `maand` is de maand waarover het formulier het inkomen vroeg (R-065). */
function uitlegBij(soort: Inkomensdocumentsoort, maand: string): string {
  switch (soort) {
    case 'besluit van de Raad':
      return `Het besluit van de Raad voor Rechtsbijstand op de aanvraag van uw advocaat. Daarin staat hoe hoog uw eigen bijdrage is. ${WEGLAKKEN}`;
    case 'bewijs van inkomen':
      return `Een bewijs van uw inkomen in ${maand}, bijvoorbeeld een loonstrook of een specificatie van uw uitkering.`;
    case 'nota van de advocaat':
      return `De nota van uw advocaat voor de eigen bijdrage. ${WEGLAKKEN}`;
  }
}

/** Wat de inwoner bij dit stuk leest, ook bij de aanvraag in het portaal. */
export const uitlegVanStuk = (soort: Inkomensdocumentsoort, aangevraagdOp: Kalenderdatum): string =>
  uitlegBij(soort, formatteerLang(inkomensmaand(aangevraagdOp)).replace(/^\d+ /, ''));

/** Hoe een stuk heet in een brief; het besluit van de Raad heeft een eigen zin. */
export const STUK_IN_DE_BRIEF: Readonly<Record<Exclude<Inkomensdocumentsoort, 'besluit van de Raad'>, string>> = {
  'bewijs van inkomen': 'uw bewijs van inkomen',
  'nota van de advocaat': 'de nota van uw advocaat',
};

export function schrijfAanvulbrief(
  { stukken, gevraagdOp, uiterlijk }: Pick<Aanvulverzoek, 'stukken' | 'gevraagdOp' | 'uiterlijk'>,
  aangevraagdOp: Kalenderdatum,
): Aanvulbrief {
  const anders = stukken.flatMap((soort) => (soort === 'besluit van de Raad' ? [] : STUK_IN_DE_BRIEF[soort]));
  return {
    regel: 'R-063',
    gevraagdOp,
    uiterlijk,
    stukken: stukken.map((soort) => ({ soort, uitleg: uitlegVanStuk(soort, aangevraagdOp) })),
    uitleg: [
      `De gemeente heeft deze stukken nodig om op uw aanvraag te beslissen. U kunt ze sturen tot en met ${formatteerLang(uiterlijk)}.`,
      'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).',
      ...(stukken.includes('besluit van de Raad')
        ? [
            'Heeft de Raad voor Rechtsbijstand nog niet beslist? Dan blijft uw aanvraag staan. U stuurt het besluit zodra u het heeft.',
          ]
        : []),
      ...(anders.length === 0
        ? []
        : [
            `Krijgt de gemeente ${anders.join(' en ')} niet op tijd, dan kan zij besluiten uw aanvraag niet te behandelen ` +
              '(Algemene wet bestuursrecht, art. 4:5).',
          ]),
    ],
    bronnen: ['B-007', 'B-105'],
  };
}
