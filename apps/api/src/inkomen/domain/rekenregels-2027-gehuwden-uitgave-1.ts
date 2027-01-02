import { centen } from './centen.js';
import type { ParametersetVoor } from './parameters.js';
import type { Rekenregels } from './rekenregels.js';

// R-065 tot en met R-067 en R-099 De rekenregels voor gehuwden vanaf 2027-01-01, uitgave 1 (docs/context/inkomen/regels.md; ADR-0048; ADR-0056, optie 3A).
//
// VERANDER DIT BESTAND NIET zodra er een besluit op rust. Een gevonden fout is een nieuwe uitgave met dezelfde ingangsdatum. Daarom staat de hele som hier, ook
// wat de regels voor een alleenstaande hetzelfde doen.
//
// - B-073 art. 3 lid 2 tot en met 4, 31, 32 en 34 [F]: het inkomen en vermogen van beiden tellen samen.
// - B-073 art. 21 onder b en 34 lid 3 onder c [F]: voor gehuwden gelden een eigen norm en een eigen vermogensgrens.
// - B-073 art. 35 lid 1 en 2, B-080 r.o. 4.2 en B-082 r.o. 4.7 [F]; afronden: [P] ([Q] U5); de drempel: [P] ([Q] J7). Zoals bij een alleenstaande.

/** 100% in honderdsten van een procent. */
const HEEL = 10_000;

export const REKENREGELS_2027_GEHUWDEN_UITGAVE_1: Rekenregels<ParametersetVoor<'gehuwden'>> = {
  ingangsdatum: '2027-01-01',
  uitgave: 1,
  voor: 'gehuwden',

  draagkracht({ maandinkomen, vermogen }, p) {
    const grens = p['vermogensgrens gehuwden'].waarde;
    const uitVermogen = vermogen.bovenDeGrens ? Math.max(0, vermogen.bedrag - grens) : 0;

    // In tienduizendsten van een cent, zodat een percentage van de norm niet hoeft te worden afgerond.
    const vrijgesteld = p['norm gehuwden'].waarde * p['vrijgesteld percentage'].waarde;
    const erboven = Math.max(0, maandinkomen * HEEL - vrijgesteld);
    // Eerst alles vermenigvuldigen, dan één keer delen. Het product past niet altijd precies in een gewoon getal.
    const teller = BigInt(erboven) * BigInt(p.draagkrachtpercentage.waarde) * BigInt(p.draagkrachtperiode.waarde);
    const noemer = BigInt(HEEL) * BigInt(HEEL);
    const uitInkomen = Number(teller / noemer);

    return {
      stappen: {
        uitVermogen: centen(uitVermogen),
        vrijgesteldInkomenInTienduizendsten: vrijgesteld,
        inkomenDaarbovenInTienduizendsten: erboven,
        uitInkomenVoorAfronden: alsKommagetal(teller, noemer),
        uitInkomen: centen(uitInkomen),
      },
      draagkracht: centen(uitVermogen + uitInkomen),
    };
  },

  bijstand({ noodzakelijkeKosten, draagkrachtNogOver }) {
    const zelfTeDragen = Math.min(noodzakelijkeKosten, draagkrachtNogOver);
    return {
      zelfTeDragen: centen(zelfTeDragen),
      bijstand: centen(noodzakelijkeKosten - zelfTeDragen),
    };
  },

  drempel({ noodzakelijkeKosten, eerdereKosten }, p) {
    if (p['drempelbedrag toepassen'].waarde === 0) return { uitkomst: 'niet toegepast' };
    const drempelbedrag = centen((p['eigen drempelbedrag'] ?? p.drempelbedrag).waarde);
    if (noodzakelijkeKosten > drempelbedrag) return { uitkomst: 'erboven', drempelbedrag };
    if (eerdereKosten === null) return { uitkomst: 'eerdere kosten nodig', drempelbedrag };
    // Precies op het drempelbedrag gaat er niet boven.
    return {
      uitkomst: noodzakelijkeKosten + eerdereKosten > drempelbedrag ? 'erboven' : 'weigeren kan',
      drempelbedrag,
    };
  },
};

/** De breuk in centen als tekst, zonder af te ronden: "21827.4". De noemer is een macht van tien. */
function alsKommagetal(teller: bigint, noemer: bigint): string {
  const decimalen = (teller % noemer)
    .toString()
    .padStart(noemer.toString().length - 1, '0')
    .replace(/0+$/, '');
  return decimalen === '' ? `${teller / noemer}` : `${teller / noemer}.${decimalen}`;
}
