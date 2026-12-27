import { centen } from './centen.js';
import type { Rekenregels } from './rekenregels.js';

// R-065, R-066 en R-067 De rekenregels vanaf 2027-01-01, uitgave 1 (docs/context/inkomen/regels.md; ADR-0048).
//
// VERANDER DIT BESTAND NIET zodra er een besluit op rust. Een gevonden fout is een nieuwe uitgave met dezelfde ingangsdatum. Daarom staat
// de hele som hier, ook wat een volgende versie misschien hetzelfde doet.
//
// - B-073 art. 35 lid 1 [F]: vermogen, en inkomen boven de bijstandsnorm, tellen mee.
// - B-080 r.o. 4.2 [F]: eerst de noodzakelijke kosten, dan wat iemand zelf kan dragen.
// - B-073 art. 35 lid 2, B-082 r.o. 4.7 [F]: weigeren kan als de kosten van twaalf maanden niet boven het drempelbedrag uitkomen.
// - Elk deel van de draagkracht is minstens nul vóór het optellen, één keer afronden op hele centen, naar beneden: eigen productregel [P]
//   ([Q] U5: er is geen bron gevonden die een afronding voorschrijft).
// - Boven de drempel telt het hele bedrag [P] ([Q] J7).

/** 100% in honderdsten van een procent. */
const HEEL = 10_000;

export const REKENREGELS_2027_UITGAVE_1: Rekenregels = {
  ingangsdatum: '2027-01-01',
  uitgave: 1,

  draagkracht({ maandinkomen, vermogen }, p) {
    const grens = p['vermogensgrens alleenstaande'].waarde;
    const uitVermogen = vermogen.bovenDeGrens ? Math.max(0, vermogen.bedrag - grens) : 0;

    // In tienduizendsten van een cent, zodat een percentage van de norm niet hoeft te worden afgerond.
    const vrijgesteld = p['norm alleenstaande'].waarde * p['vrijgesteld percentage'].waarde;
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
