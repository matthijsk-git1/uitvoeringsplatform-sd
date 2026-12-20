import { describe, expect, it } from 'vitest';
import { BuitenFeestdagentabel, geenWerkdagVolgensAtw } from '../../wmo-melding/domain/feestdagen.js';
import { type Kalenderdatum, kalenderdatum, plusDagen } from '../../wmo-melding/domain/kalenderdatum.js';
import { aanvraagdatumUit, toetsDagVanOntvangst } from './aanvraagdatum.js';
import { bepaalBeslistermijn, binnenBeslistermijn } from './beslistermijn.js';

const termijn = (aanvraagdatum: string) => bepaalBeslistermijn(kalenderdatum(aanvraagdatum));

// De gevallen zijn de cases GC-137 tot en met GC-140 (R-026); de golden cases schrijft Matthijs.
describe('R-026 de beslistermijn', () => {
  it('GC-137: aanvraag op maandag 8 februari 2027 eindigt op maandag 22 februari 2027', () => {
    expect(termijn('2027-02-08')).toEqual({
      regel: 'R-026',
      aanvraagdatum: '2027-02-08',
      tweeWekenNaAanvraag: '2027-02-22',
      einddatum: '2027-02-22',
      verschuiving: null,
      uitleg:
        'De gemeente beslist uiterlijk op 22 februari 2027: twee weken na de aanvraag van 8 februari 2027 (Wmo 2015, art. 2.3.5 lid 2).',
      bronnen: ['B-001'],
    });
  });

  it('GC-138: einde op zondag 28 februari 2027 schuift naar maandag 1 maart 2027', () => {
    const uitkomst = termijn('2027-02-14');

    expect(uitkomst.tweeWekenNaAanvraag).toBe('2027-02-28');
    expect(uitkomst.einddatum).toBe('2027-03-01');
    expect(uitkomst.verschuiving).toEqual({ van: '2027-02-28', reden: { soort: 'zondag' } });
    expect(uitkomst.uitleg).toBe(
      'De gemeente beslist uiterlijk op 1 maart 2027: twee weken na de aanvraag van 14 februari 2027 valt op een zondag, daarom schuift het einde naar de eerstvolgende werkdag (Wmo 2015, art. 2.3.5 lid 2; Algemene termijnenwet, art. 1).',
    );
    expect(uitkomst.bronnen).toEqual(['B-001', 'B-006']);
  });

  it('GC-139: einde op Eerste Kerstdag 2026 schuift over Tweede Kerstdag en zondag naar maandag 28 december', () => {
    const uitkomst = termijn('2026-12-11');

    expect(uitkomst.tweeWekenNaAanvraag).toBe('2026-12-25');
    expect(uitkomst.einddatum).toBe('2026-12-28');
    expect(uitkomst.verschuiving).toEqual({ van: '2026-12-25', reden: { soort: 'feestdag', naam: 'Eerste Kerstdag' } });
  });

  it('GC-140: einde op Goede Vrijdag 2027 schuift over het weekend en Tweede Paasdag naar dinsdag 30 maart', () => {
    const uitkomst = termijn('2027-03-12');

    expect(uitkomst.tweeWekenNaAanvraag).toBe('2027-03-26');
    expect(uitkomst.einddatum).toBe('2027-03-30');
    expect(uitkomst.verschuiving).toEqual({ van: '2027-03-26', reden: { soort: 'feestdag', naam: 'Goede Vrijdag' } });
  });

  it('GC-130: bevestigd op zaterdag 00:20 Nederlandse tijd (vrijdag 23:20 UTC) telt als zaterdag; einde op maandag 1 maart', () => {
    const aanvraagdatum = aanvraagdatumUit('2027-02-12T23:20:00Z');

    expect(aanvraagdatum).toBe('2027-02-13');
    expect(bepaalBeslistermijn(aanvraagdatum).einddatum).toBe('2027-03-01');
    // Veertien dagen later is zaterdag 27 februari; het einde schuift over de zondag (Atw art. 1).
    expect(bepaalBeslistermijn(aanvraagdatum).verschuiving).toEqual({
      van: '2027-02-27',
      reden: { soort: 'zaterdag' },
    });
    expect(aanvraagdatumUit('2027-02-13T00:20:00+01:00')).toBe('2027-02-13');
  });

  it('een aanvraag na een te laat onderzoek is een gewone aanvraag: 23 februari tot 9 maart 2027 (GC-132)', () => {
    expect(termijn('2027-02-23').einddatum).toBe('2027-03-09');
  });

  it('een aanvraag op 8 maart 2027 eindigt op maandag 22 maart 2027 (GC-157)', () => {
    expect(termijn('2027-03-08').einddatum).toBe('2027-03-22');
  });

  it('weigert een einde in een jaar dat de feestdagentabel niet volledig dekt (ADR-0015)', () => {
    expect(() => termijn('2028-12-20')).toThrow(BuitenFeestdagentabel);
  });

  it('weigert een tijdstip zonder tijdzone als aanvraagdatum', () => {
    expect(() => aanvraagdatumUit('2027-02-08T10:15:00')).toThrow('Tijdstip zonder tijdzone');
  });

  // Atw art. 2 is niet gebouwd [A] (R-026): een termijn van ten minste drie dagen bevat minstens twee dagen die geen
  // zaterdag, zondag of feestdag zijn. Deze test loopt elke aanvraagdatum na waarvan het einde in de tabel valt, en
  // faalt als een nieuwe feestdag de aanname breekt.
  it('elke beslistermijn in de jaren van de tabel bevat minstens twee werkdagen (Atw art. 2)', () => {
    let geteld = 0;
    for (let dag = kalenderdatum('2026-01-01'); dag <= '2028-12-31'; dag = plusDagen(dag, 1)) {
      let einde: Kalenderdatum;
      try {
        einde = bepaalBeslistermijn(dag).einddatum;
      } catch (fout) {
        if (fout instanceof BuitenFeestdagentabel) continue;
        throw fout;
      }
      let werkdagen = 0;
      for (let d = plusDagen(dag, 1); d <= einde; d = plusDagen(d, 1)) {
        if (geenWerkdagVolgensAtw(d) === null) werkdagen += 1;
      }
      expect(werkdagen, `aanvraagdatum ${dag}`).toBeGreaterThanOrEqual(2);
      // Het einde is nooit zelf een zaterdag, zondag of feestdag (Atw art. 1 lid 1).
      expect(geenWerkdagVolgensAtw(einde), `einde ${einde}`).toBeNull();
      geteld += 1;
    }
    // 2026, 2027 en 2028 tot en met half december: de laatste dagen van 2028 eindigen in 2029, buiten de tabel.
    expect(geteld).toBeGreaterThan(1070);
  });
});

describe('R-026 binnen de beslistermijn bekendgemaakt (afgeleid, niet opgeslagen)', () => {
  const einde = kalenderdatum('2027-02-22');

  it('GC-154 (a): bekendgemaakt op de laatste dag is binnen de termijn', () => {
    expect(binnenBeslistermijn(kalenderdatum('2027-02-22'), einde)).toEqual({ regel: 'R-026', binnenTermijn: true });
  });

  it('GC-154 (b): bekendgemaakt op de dag erna is niet binnen de termijn', () => {
    expect(binnenBeslistermijn(kalenderdatum('2027-02-23'), einde)).toEqual({ regel: 'R-026', binnenTermijn: false });
  });

  it('bekendgemaakt op 15 februari is binnen de termijn (GC-151)', () => {
    expect(binnenBeslistermijn(kalenderdatum('2027-02-15'), einde).binnenTermijn).toBe(true);
  });
});

describe('R-025 de dag van ontvangst bij registreren door de consulent', () => {
  const peildatum = kalenderdatum('2027-02-10');

  it('een eerdere dag mag (GC-133)', () => {
    expect(toetsDagVanOntvangst(kalenderdatum('2027-02-08'), peildatum)).toEqual({
      regel: 'R-025',
      toegestaan: true,
      reden: null,
    });
  });

  it('de dag zelf mag', () => {
    expect(toetsDagVanOntvangst(peildatum, peildatum).toegestaan).toBe(true);
  });

  it('een dag in de toekomst wordt geweigerd (GC-134)', () => {
    expect(toetsDagVanOntvangst(kalenderdatum('2027-02-11'), peildatum)).toEqual({
      regel: 'R-025',
      toegestaan: false,
      reden: 'dag van ontvangst in de toekomst',
    });
  });
});
