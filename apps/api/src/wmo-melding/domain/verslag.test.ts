import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import {
  isVerouderd,
  LETTERS,
  ONDERWERPEN,
  onderzoekUitgevoerd,
  standVan,
  toetsConcept,
  toetsVerstrekken,
} from './verslag.js';

const document = readFileSync(
  new URL('../../../../../docs/context/wmo-melding/zeven-onderwerpen.md', import.meta.url),
  'utf8',
);

describe('de zeven onderwerpen (B-001 art. 2.3.2 lid 4)', () => {
  it('staan in de code letterlijk zoals in docs/context/wmo-melding/zeven-onderwerpen.md', () => {
    const uitDocument = [...document.matchAll(/^\| ([a-g]) \| (.+?) \|$/gm)].map((r) => [r[1], r[2]]);

    expect(ONDERWERPEN.map((o) => [o.letter, o.wettekst])).toEqual(uitDocument);
    expect(LETTERS).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  });
});

describe('R-012 een concept bijwerken', () => {
  it('een onderwerp mag leeg zijn, inhoud hebben, of niet van toepassing zijn met een reden', () => {
    expect(
      toetsConcept([
        { letter: 'a', inhoud: 'Synthetisch: woont alleen', herkomst: 'gesprek 2026-10-19' },
        { letter: 'd', nietVanToepassing: { reden: 'Geen mantelzorger' }, herkomst: 'gesprek 2026-10-19' },
        { letter: 'g' },
      ]),
    ).toEqual({
      geldig: true,
      onderwerpen: [
        {
          letter: 'a',
          inhoud: 'Synthetisch: woont alleen',
          nietVanToepassingReden: null,
          herkomst: 'gesprek 2026-10-19',
        },
        { letter: 'd', inhoud: null, nietVanToepassingReden: 'Geen mantelzorger', herkomst: 'gesprek 2026-10-19' },
        { letter: 'g', inhoud: null, nietVanToepassingReden: null, herkomst: null },
      ],
    });
  });

  // ADR-0028, aanvulling 2026-12-04: de fout noemt het onderwerp als veld, behalve bij een onbekende letter.
  it('weigert een onbekende letter, een letter twee keer, en inhoud samen met niet van toepassing', () => {
    expect(toetsConcept([{ letter: 'h', inhoud: 'x' }])).toEqual({ geldig: false, fout: 'onbekend onderwerp h' });
    expect(toetsConcept([{ letter: 'a' }, { letter: 'a' }])).toEqual({
      geldig: false,
      fout: 'onderwerp a dubbel',
      letter: 'a',
    });
    expect(toetsConcept([{ letter: 'b', inhoud: 'x', nietVanToepassing: { reden: 'y' } }])).toEqual({
      geldig: false,
      fout: 'onderwerp b heeft inhoud én niet van toepassing',
      letter: 'b',
    });
  });

  it('niet van toepassing vraagt een reden', () => {
    expect(toetsConcept([{ letter: 'd', nietVanToepassing: { reden: '  ' } }])).toEqual({
      geldig: false,
      fout: 'onderwerp d: reden ontbreekt',
      letter: 'd',
    });
  });

  it('begrenst de lengte: inhoud 10.000, reden 1.000 en herkomst 200 tekens', () => {
    expect(toetsConcept([{ letter: 'a', inhoud: 'x'.repeat(10_001) }])).toEqual({
      geldig: false,
      fout: 'onderwerp a: te lang',
      letter: 'a',
    });
    expect(toetsConcept([{ letter: 'c', inhoud: 'x', herkomst: 'x'.repeat(201) }])).toMatchObject({
      geldig: false,
      letter: 'c',
    });
    expect(toetsConcept([{ letter: 'd', nietVanToepassing: { reden: 'x'.repeat(1_001) } }])).toMatchObject({
      geldig: false,
      letter: 'd',
    });
  });
});

describe('R-013 onderzoek uitgevoerd (besluiten-briefing-d.md punt 1)', () => {
  const einde = kalenderdatum('2026-11-09');

  it('nog niet verstrekt: niet uitgevoerd', () => {
    expect(onderzoekUitgevoerd(null, einde)).toEqual({ uitgevoerdOp: null, dag: null, binnenTermijn: null });
  });

  it('verstrekt op de laatste dag in Nederlandse tijd: binnen de termijn', () => {
    expect(onderzoekUitgevoerd('2026-11-09T22:30:00.000Z', einde)).toEqual({
      uitgevoerdOp: '2026-11-09T22:30:00.000Z',
      dag: '2026-11-09',
      binnenTermijn: 'ja',
    });
  });

  it('een dag later, ook als het in UTC nog de laatste dag is: niet binnen de termijn', () => {
    expect(onderzoekUitgevoerd('2026-11-09T23:30:00.000Z', einde)).toMatchObject({
      dag: '2026-11-10',
      binnenTermijn: 'nee',
    });
  });

  it('zonder einddatum (buiten de feestdagentabel): wel de dag, binnen de termijn onbekend', () => {
    expect(onderzoekUitgevoerd('2026-11-09T09:00:00.000Z', null)).toMatchObject({ binnenTermijn: null });
  });
});

describe('R-014 verstrekken: alle zeven onderwerpen ingevuld of niet van toepassing', () => {
  const vol = LETTERS.map((letter) => ({ letter, inhoud: `Synthetisch: ${letter}`, nietVanToepassingReden: null }));

  it('alle zeven ingevuld, of een met niet van toepassing en reden: geldig', () => {
    expect(toetsVerstrekken(vol)).toEqual({ geldig: true });
    const metNvt = vol.map((o) =>
      o.letter === 'd' ? { ...o, inhoud: null, nietVanToepassingReden: 'Geen mantelzorger' } : o,
    );
    expect(toetsVerstrekken(metNvt)).toEqual({ geldig: true });
  });

  it('een leeg of ontbrekend onderwerp: ongeldig, met de lege letters', () => {
    const zonderD = vol.map((o) => (o.letter === 'd' ? { ...o, inhoud: null } : o));
    expect(toetsVerstrekken(zonderD)).toEqual({ geldig: false, leeg: ['d'], fout: 'onderwerp d leeg' });
    expect(toetsVerstrekken(vol.filter((o) => o.letter !== 'g' && o.letter !== 'a'))).toMatchObject({
      leeg: ['a', 'g'],
    });
  });

  it('de stand van een onderwerp', () => {
    expect(standVan({ inhoud: 'x', nietVanToepassingReden: null })).toBe('ingevuld');
    expect(standVan({ inhoud: null, nietVanToepassingReden: 'y' })).toBe('niet van toepassing');
    expect(standVan({ inhoud: null, nietVanToepassingReden: null })).toBe('leeg');
  });
});

describe('R-092 van wmo-aanvraag: is het verslag bij de aanvraag ouder dan een half jaar?', () => {
  it.each([
    ['2027-08-01', false],
    ['2027-08-02', true],
  ])('verstrekt op 2027-02-01, aangevraagd op %s: %s', (aanvraagdatum, verouderd) => {
    expect(isVerouderd(kalenderdatum('2027-02-01'), kalenderdatum(aanvraagdatum))).toBe(verouderd);
  });
});
