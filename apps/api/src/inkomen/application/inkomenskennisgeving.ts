import { formatteerLang, type Kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import type { Kennisgevingstekst } from '../../kennisgeving/domain/kennisgeving.js';
import type { Inkomensberichtsoort } from './inkomensbericht.js';

/**
 * Wat de mail vanaf 2027-01-01 over een bericht van Inkomen zegt (R-060, R-063 en R-068; B-007 art. 2:10 lid 2). Niet dat het om bijstand gaat (ADR-0050): wie meeleest,
 * leert er niets uit [P]. Wanneer en hoe de mail gaat, is voor elk domein gelijk (`kennisgeving/`).
 */
export function tekstBij(soort: Inkomensberichtsoort, datum: Kalenderdatum): Kennisgevingstekst {
  switch (soort) {
    case 'ontvangstbevestiging':
      return {
        watHetIs: 'Bevestiging dat wij een aanvraag van u hebben ontvangen.',
        watHetBetekent: `De gemeente beslist uiterlijk op ${formatteerLang(datum)}.`,
        termijn: null,
      };
    case 'aanvulling gevraagd':
      return {
        watHetIs: 'Een vraag om stukken bij een aanvraag die u heeft gedaan.',
        watHetBetekent:
          'De gemeente kan pas beslissen als de stukken er zijn. Zonder de stukken kan het zijn dat zij uw aanvraag niet behandelt.',
        termijn: `U kunt de stukken sturen tot en met ${formatteerLang(datum)}.`,
      };
    case 'besluit':
      return {
        watHetIs: 'Een besluit van de gemeente op een aanvraag van u.',
        watHetBetekent:
          'In het bericht leest u wat de gemeente heeft besloten. Bent u het er niet mee eens, dan kunt u bezwaar maken; in het bericht staat hoe.',
        termijn: `Bezwaar maken kan tot en met ${formatteerLang(datum)} (Awb, art. 6:7 en 6:8).`,
      };
  }
}
