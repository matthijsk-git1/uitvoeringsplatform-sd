import { formatteerLang } from '../../kalender/domain/kalenderdatum.js';
import type { Bijstandsberekening } from './bijstandsberekening.js';
import { type Centen, centen, formatteerBedrag } from './centen.js';

// R-067 en R-068 De berekening in gewone taal, voor de brief aan de inwoner (docs/context/inkomen/regels.md; V-I1 punt 5).
// B-007 art. 3:46 [F]: een besluit rust op een deugdelijke motivering. Elk bedrag komt uit de berekening; hier wordt niets uitgerekend.

export interface Berekeningsstap {
  readonly stap: string;
  readonly uitkomst: string;
}

const procent = (honderdsten: number): string => `${String(honderdsten / 100).replace('.', ',')}%`;

/** Een tussenstap in tienduizendsten van een cent, met alle cijfers die ze heeft: "€ 1.592,855". */
function formatteerPrecies(tienduizendsten: number): string {
  const rest = String(tienduizendsten % 10_000)
    .padStart(4, '0')
    .replace(/0+$/, '');
  return `${formatteerBedrag(centen(Math.trunc(tienduizendsten / 10_000)))}${rest}`;
}

const maanden = (aantal: number): string => (aantal === 1 ? 'één maand' : `${aantal} maanden`);

export function legBerekeningUit(
  berekening: Bijstandsberekening,
  /** Weigert de gemeente om het drempelbedrag, dan staat ook die vergelijking erbij (R-066). */
  metDrempel: boolean,
): readonly Berekeningsstap[] {
  const { invoer, parameters, stappen, periode, drempel } = berekening;
  const norm = `${procent(parameters['vrijgesteld percentage'].waarde)} van de bijstandsnorm van ${formatteerBedrag(centen(parameters['norm alleenstaande'].waarde))}`;
  const deel = `${procent(parameters.draagkrachtpercentage.waarde)} daarvan, over ${maanden(parameters.draagkrachtperiode.waarde)}`;
  const grens = formatteerBedrag(centen(parameters['vermogensgrens alleenstaande'].waarde));
  const anders = centen(invoer.andereKosten.reduce((som, k) => som + k.bedrag, 0));
  const stap = (tekst: string, bedrag: Centen): Berekeningsstap => ({
    stap: tekst,
    uitkomst: formatteerBedrag(bedrag),
  });
  return [
    stap('Uw inkomen per maand', invoer.maandinkomen),
    {
      stap: `Dit deel telt niet mee: ${norm}`,
      uitkomst: formatteerPrecies(stappen.vrijgesteldInkomenInTienduizendsten),
    },
    { stap: 'Wat u daarboven heeft', uitkomst: formatteerPrecies(stappen.inkomenDaarbovenInTienduizendsten) },
    stap(`Wat u uit uw inkomen kunt betalen: ${deel}`, stappen.uitInkomen),
    stap(`Wat u uit uw vermogen kunt betalen: alles boven ${grens}`, stappen.uitVermogen),
    stap(
      `Samen, voor ${formatteerLang(periode.begin)} tot en met ${formatteerLang(periode.einde)}`,
      berekening.draagkracht,
    ),
    ...(invoer.andereKosten.length === 0
      ? []
      : [
          stap('Daarvan betaalde u al andere bijzondere kosten', anders),
          stap('Dit is er nog over', berekening.draagkrachtNogOver),
        ]),
    stap('Uw eigen bijdrage voor de advocaat', invoer.noodzakelijkeKosten),
    stap('Dit deel betaalt u zelf', berekening.zelfTeDragen),
    stap('Dit blijft over', berekening.bijstand),
    ...(metDrempel && drempel.uitkomst !== 'niet toegepast'
      ? [
          stap(
            'Uw bijzondere kosten in twaalf maanden, met deze kosten erbij',
            centen(invoer.noodzakelijkeKosten + (invoer.eerdereKosten?.bedrag ?? 0)),
          ),
          stap('Het drempelbedrag', drempel.drempelbedrag),
        ]
      : []),
  ];
}
