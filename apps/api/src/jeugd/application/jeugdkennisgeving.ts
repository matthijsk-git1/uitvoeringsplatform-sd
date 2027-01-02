import type { GemeenteId } from '../../gemeente/gemeente.js';
import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Kennisgevingstekst } from '../../kennisgeving/domain/kennisgeving.js';
import type { Gezagsbron } from '../../personen/application/gezagsbron.js';
import type { Bsn } from '../../personen/domain/koppelen.js';
import type { Jeugdberichtsoort } from './jeugdbericht.js';
import type { Jeugdopslag } from './jeugdopslag.js';
import { gezagVolgens, oordeelOver } from './kinderen-toetsen.js';

// R-037, R-039, R-043, R-049 en R-094 De kennisgeving bij een bericht van Jeugd (docs/context/jeugd/regels.md; ADR-0031, aanvulling
// 2026-12-22). Wanneer en hoe ze gaat, is voor elk domein gelijk (`kennisgeving/`); hier staat wat Jeugd anders doet.
// - Vlak voor elke mail een verse toets van het gezag. Mag de ouder niet meer, dan gaat er geen mail, en ook later niet; zwijgt de
//   bron, dan gaat er nu geen en probeert de kennisgever het later opnieuw (V-J15).
// - De mail noemt geen kind, geen nummer en niet dat het om jeugdhulp gaat: wie meeleest, leert er niets uit [P].

/** Wat de mail vanaf 2027-01-01 over het bericht zegt (B-007 art. 2:10 lid 2). */
export function tekstBij(soort: Jeugdberichtsoort, datum: Kalenderdatum | null): Kennisgevingstekst {
  // R-049, R-095 en R-096 [P]: de mail zegt niet dat er is ingetrokken, doorgestuurd of gesloten; dat leest de ouder na het inloggen.
  if (soort === 'aanvraag ingetrokken' || soort === 'doorgestuurd' || soort === 'zaak gesloten') {
    return {
      watHetIs: 'Een bevestiging bij een aanvraag van u.',
      watHetBetekent: 'In het bericht leest u wat de gemeente heeft vastgelegd. U hoeft niets te doen.',
      termijn: null,
    };
  }
  if (datum === null) throw new Error('Een bericht van Jeugd zonder de datum voor de mail');
  switch (soort) {
    case 'ontvangstbevestiging':
      return {
        watHetIs: 'Bevestiging dat wij een aanvraag van u hebben ontvangen.',
        watHetBetekent: `De gemeente beslist uiterlijk op ${formatteerLang(datum)}.`,
        termijn: null,
      };
    // R-094 [P]: de mail zegt niet dat de gemeente van plan is af te wijzen; dat leest de ouder na het inloggen.
    case 'reactie gevraagd':
      return {
        watHetIs: 'Een vraag van de gemeente bij een aanvraag van u.',
        watHetBetekent:
          'De gemeente wil graag uw reactie voordat zij beslist. In het bericht leest u waarover, en hoe u kunt reageren.',
        termijn: `Reageren kan tot en met ${formatteerLang(datum)} (Awb, art. 4:7).`,
      };
    // R-094 [P]: de mail zegt niet wat er ontbreekt, en ook niet over wie het gaat.
    case 'aanvulling gevraagd':
      return {
        watHetIs: 'Een vraag van de gemeente bij een aanvraag van u.',
        watHetBetekent:
          'De gemeente heeft nog iets van u nodig voordat zij kan beslissen. In het bericht leest u wat, hoe u het kunt geven, en wat er kan ' +
          'gebeuren als het niet komt.',
        termijn: `U kunt het geven tot en met ${formatteerLang(datum)} (Awb, art. 4:5).`,
      };
    case 'besluit':
      return {
        watHetIs: 'Een besluit van de gemeente op een aanvraag van u.',
        watHetBetekent:
          'In het bericht leest u wat de gemeente heeft besloten. Bent u het er niet mee eens, dan kunt u bezwaar maken; ' +
          'in het bericht staat hoe.',
        termijn: `Bezwaar maken kan tot en met ${formatteerLang(datum)} (Awb, art. 6:7 en 6:8).`,
      };
  }
}

/** Van wie en over wie een bericht is, om het gezag te toetsen. De BSN's komen niet verder dan de bron. */
export interface BerichtOmTeToetsen {
  readonly aanvraag: string;
  readonly ouder: string;
  readonly bsnOuder: Bsn;
  readonly jeugdige: string;
  readonly bsnJeugdige: Bsn;
  /** JJJJ-MM-DD */
  readonly geboortedatum: string;
  readonly geblokkeerd: boolean;
}

/** Mag de ouder dit bericht nu nog zien? Legt de toets vast, zodat de taak van de consulent eruit volgt (V-J15). */
export async function magNogZien(
  bron: Gezagsbron,
  opslag: Pick<Jeugdopslag, 'voegVaststellingToe'>,
  gemeente: GemeenteId,
  bericht: BerichtOmTeToetsen,
  tijdstip: string,
  nieuwId: () => string,
): Promise<'ja' | 'nee' | 'onbekend'> {
  const over = await gezagVolgens(bron, gemeente, bericht.bsnJeugdige);
  const { antwoord, inOnderzoek, bevoegdheid } = oordeelOver(bericht.bsnOuder, bericht, over, tijdstip);
  await opslag.voegVaststellingToe({
    id: `JV-${nieuwId()}`,
    ouder: bericht.ouder,
    jeugdige: bericht.jeugdige,
    aanvraag: bericht.aanvraag,
    handeling: 'mailen',
    tijdstip,
    bron: bron.naam,
    antwoord,
    inOnderzoek,
    uitkomst: bevoegdheid.uitkomst,
  });
  if (bevoegdheid.uitkomst === 'bron niet bereikbaar') return 'onbekend';
  return bevoegdheid.uitkomst === 'bevoegd' ? 'ja' : 'nee';
}
