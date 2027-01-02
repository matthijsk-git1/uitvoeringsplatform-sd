import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { type Centen, formatteerBedrag } from './centen.js';
import { inkomensmaand } from './aanvraagformulier.js';
import type { Aanvulverzoek } from './aanvulling.js';
import type { Aanvulstuk } from './document.js';

// R-063 De brief waarin de gemeente om stukken vraagt (docs/context/inkomen/regels.md). Ze staat in het portaal, of de consulent stuurt haar per post.
// - B-007 art. 4:5 lid 1 onder c [F]: de gemeente mag een aanvraag niet behandelen als er na de termijn nog te weinig is; de brief zegt dat vooraf.
// - Heeft de Raad nog niet beslist, dan stelt de gemeente de aanvraag daarom niet buiten behandeling [P] (V-I25).
// - De omschrijving van de rechtszaak mag weg (B-020 art. 5 lid 1 onder c [F]; P1).

export interface Aanvulbrief {
  readonly regel: 'R-063';
  readonly gevraagdOp: Kalenderdatum;
  readonly uiterlijk: Kalenderdatum;
  readonly stukken: readonly { readonly soort: Aanvulstuk; readonly uitleg: string }[];
  /** Alinea's onder de stukken. */
  readonly uitleg: readonly string[];
  readonly bronnen: readonly string[];
}

const WEGLAKKEN = 'De omschrijving van uw rechtszaak mag u onleesbaar maken.';

/** Wat de inwoner stuurt; `maand` is de maand waarover het formulier het inkomen vroeg (R-065), en `grens` de vermogensgrens op de dag van aanvraag. */
function uitlegBij(soort: Aanvulstuk, maand: string, grens: Centen | null): string {
  switch (soort) {
    case 'besluit van de Raad':
      return `Het besluit van de Raad voor Rechtsbijstand op de aanvraag van uw advocaat. Daarin staat hoe hoog uw eigen bijdrage is. ${WEGLAKKEN}`;
    case 'bewijs van inkomen':
      return `Een bewijs van uw inkomen in ${maand}, bijvoorbeeld een loonstrook of een specificatie van uw uitkering.`;
    case 'nota van de advocaat':
      return `De nota van uw advocaat voor de eigen bijdrage. ${WEGLAKKEN}`;
    // Dezelfde vragen als in het portaal: niet meer dan nodig (B-020 art. 5 lid 1 onder c; P1).
    case 'opgave woonsituatie':
      return 'Met wie u woont: alleen, met een partner, met een kind, of met anderen. Namen zijn niet nodig.';
    case 'opgave vermogen':
      return grens === null
        ? 'Hoe hoog uw vermogen is. Dat is wat u heeft aan spaargeld en andere bezittingen, min uw schulden.'
        : `Of uw vermogen meer is dan ${formatteerBedrag(grens)}. Uw vermogen is wat u heeft aan spaargeld en andere bezittingen, min uw schulden. ` +
            'Is het meer, schrijf dan ook hoe hoog het is.';
    case 'opgave rekeningnummer':
      return 'Het rekeningnummer (IBAN) waarop u het geld wilt krijgen.';
    // B-073 art. 43 lid 2 [F]: schriftelijke toestemming. Wie met DigiD antwoordt, hoeft niets te sturen (R-098).
    case 'toestemming partner':
      return 'Een briefje van uw partner waarin staat dat uw partner het eens is met deze aanvraag, met de naam, de datum en een handtekening.';
  }
}

/** Wat de inwoner bij dit stuk leest, ook bij de aanvraag in het portaal. */
export const uitlegVanStuk = (soort: Aanvulstuk, aangevraagdOp: Kalenderdatum, grens: Centen | null = null): string =>
  uitlegBij(soort, formatteerLang(inkomensmaand(aangevraagdOp)).replace(/^\d+ /, ''), grens);

/** Hoe een stuk heet in een brief; het besluit van de Raad heeft een eigen zin. */
export const STUK_IN_DE_BRIEF: Readonly<Record<Exclude<Aanvulstuk, 'besluit van de Raad'>, string>> = {
  'bewijs van inkomen': 'uw bewijs van inkomen',
  'nota van de advocaat': 'de nota van uw advocaat',
  'opgave woonsituatie': 'uw antwoord op de vraag met wie u woont',
  'opgave vermogen': 'uw opgave van uw vermogen',
  'opgave rekeningnummer': 'uw rekeningnummer',
  'toestemming partner': 'de toestemming van uw partner',
};

export function schrijfAanvulbrief(
  { stukken, gevraagdOp, uiterlijk }: Pick<Aanvulverzoek, 'stukken' | 'gevraagdOp' | 'uiterlijk'>,
  aangevraagdOp: Kalenderdatum,
  /** De vermogensgrens op de dag van aanvraag; null als ze niet bekend is. */
  grens: Centen | null = null,
): Aanvulbrief {
  const anders = stukken.flatMap((soort) => (soort === 'besluit van de Raad' ? [] : STUK_IN_DE_BRIEF[soort]));
  return {
    regel: 'R-063',
    gevraagdOp,
    uiterlijk,
    stukken: stukken.map((soort) => ({ soort, uitleg: uitlegVanStuk(soort, aangevraagdOp, grens) })),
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
