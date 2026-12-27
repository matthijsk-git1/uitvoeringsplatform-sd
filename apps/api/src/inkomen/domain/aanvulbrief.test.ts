import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { schrijfAanvulbrief } from './aanvulbrief.js';
import type { Inkomensdocumentsoort } from './document.js';

// R-063 (docs/context/inkomen/regels.md; V-I25).
const brief = (...stukken: Inkomensdocumentsoort[]) =>
  schrijfAanvulbrief(
    { stukken, gevraagdOp: kalenderdatum('2027-01-27'), uiterlijk: kalenderdatum('2027-02-10') },
    kalenderdatum('2027-01-25'),
  );

describe('de brief waarin de gemeente om stukken vraagt (B-007 art. 4:5 en 4:15)', () => {
  it('V-I25: noemt het stuk, de laatste dag, en wat er gebeurt als het er niet is', () => {
    expect(brief('besluit van de Raad')).toEqual({
      regel: 'R-063',
      gevraagdOp: '2027-01-27',
      uiterlijk: '2027-02-10',
      stukken: [{ soort: 'besluit van de Raad', uitleg: expect.stringContaining('hoe hoog uw eigen bijdrage is') }],
      uitleg: [
        'De gemeente heeft deze stukken nodig om op uw aanvraag te beslissen. U kunt ze sturen tot en met 10 februari 2027.',
        'Zolang de gemeente wacht, staat de termijn om te beslissen stil. Die dagen komen erbij (Algemene wet bestuursrecht, art. 4:15).',
        'Heeft de Raad voor Rechtsbijstand nog niet beslist? Dan blijft uw aanvraag staan. U stuurt het besluit zodra u het heeft.',
      ],
      bronnen: ['B-007', 'B-105'],
    });
  });

  it('bij een ander stuk staat erbij dat de gemeente de aanvraag anders misschien niet behandelt', () => {
    const gevolg =
      'Krijgt de gemeente uw bewijs van inkomen niet op tijd, dan kan zij besluiten uw aanvraag niet te behandelen';
    expect(brief('bewijs van inkomen').uitleg.at(-1)).toContain(gevolg);
    expect(brief('besluit van de Raad', 'bewijs van inkomen').uitleg).toHaveLength(4);
    expect(brief('bewijs van inkomen', 'nota van de advocaat').uitleg.at(-1)).toContain(
      'uw bewijs van inkomen en de nota van uw advocaat',
    );
  });

  it('het bewijs van inkomen gaat over de maand van het formulier (R-065)', () => {
    expect(brief('bewijs van inkomen').stukken[0]?.uitleg).toContain('december 2026');
  });

  it('noemt geen bedrag', () => {
    expect(JSON.stringify(brief('besluit van de Raad', 'bewijs van inkomen', 'nota van de advocaat'))).not.toMatch(/€/);
  });
});
