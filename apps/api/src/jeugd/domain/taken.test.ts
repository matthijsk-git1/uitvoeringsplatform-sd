import { describe, expect, it } from 'vitest';
import { openTaken, type ToetsBijHandeling, takenNaSluiten } from './taken.js';

// R-039 en R-040 De open taken van een aanvraag: afgeleid, nooit opgeslagen (ADR-0029).
const zaak = {
  andereOuderNodig: true,
  laatsteUitkomst: undefined,
  leeftijd: 10,
  toetsen: [],
  bekendgemaakt: false,
  toewijzing: null,
  afgesloten: [],
} as const;
const toets = (
  handeling: ToetsBijHandeling['handeling'],
  uitkomst: ToetsBijHandeling['uitkomst'],
  tijdstip: string,
): ToetsBijHandeling => ({ handeling, uitkomst, tijdstip, antwoord: 'gezamenlijk ouderlijk gezag' });

describe('de open taken van een aanvraag', () => {
  it.each(['bezwaar', 'niet bereikt'] as const)('%s: de taak andere ouder', (laatsteUitkomst) => {
    expect(openTaken({ ...zaak, laatsteUitkomst })).toEqual(['andere ouder']);
  });

  it('geen bezwaar, nog niets vastgelegd, of nu één ouder met gezag: geen taak', () => {
    expect(openTaken({ ...zaak, laatsteUitkomst: 'geen bezwaar gebleken' })).toEqual([]);
    expect(openTaken(zaak)).toEqual([]);
    expect(openTaken({ ...zaak, andereOuderNodig: false, laatsteUitkomst: 'bezwaar' })).toEqual([]);
  });

  it('wordt het kind twaalf, dan een taak; zonder geboortedatum niet', () => {
    expect(openTaken({ ...zaak, leeftijd: 11 })).toEqual([]);
    expect(openTaken({ ...zaak, leeftijd: 12, laatsteUitkomst: 'bezwaar' })).toEqual([
      'andere ouder',
      'kind twaalf geworden',
    ]);
    expect(openTaken({ ...zaak, leeftijd: null })).toEqual([]);
  });

  describe('bevoegdheid veranderd (V-J15)', () => {
    const gestopt = toets('mailen', 'niet bevoegd', '2027-03-15T10:01:00.000Z');

    it('ontstaat als de aanvrager bij een handeling van de gemeente niet meer bevoegd is', () => {
      expect(openTaken({ ...zaak, toetsen: [gestopt] })).toEqual(['bevoegdheid veranderd']);
      expect(openTaken({ ...zaak, toetsen: [gestopt, gestopt] })).toEqual(['bevoegdheid veranderd']);
    });

    it('niet als de bron zwijgt, en niet meer als een latere toets weer goed is', () => {
      const stil = toets('mailen', 'bron niet bereikbaar', '2027-03-15T10:01:00.000Z');
      expect(openTaken({ ...zaak, toetsen: [stil] })).toEqual([]);
      expect(
        openTaken({ ...zaak, toetsen: [gestopt, toets('mailen', 'bevoegd', '2027-03-15T11:00:00.000Z')] }),
      ).toEqual([]);
    });

    it('is weg na het afsluiten, en komt terug als het daarna weer gebeurt', () => {
      const afgesloten = [{ taak: 'bevoegdheid veranderd', tijdstip: '2027-03-15T12:00:00.000Z' }] as const;
      expect(openTaken({ ...zaak, toetsen: [gestopt], afgesloten })).toEqual([]);
      const later = toets('vaststellen', 'niet bevoegd', '2027-03-16T09:00:00.000Z');
      expect(openTaken({ ...zaak, toetsen: [gestopt, later], afgesloten })).toEqual(['bevoegdheid veranderd']);
    });
  });

  it('bekendgemaakt bij gezamenlijk gezag: beoordelen of ook de andere ouder het besluit krijgt', () => {
    const toetsen = [toets('vaststellen', 'bevoegd', '2027-03-15T10:00:00.000Z')];
    expect(openTaken({ ...zaak, toetsen })).toEqual([]);
    expect(openTaken({ ...zaak, toetsen, bekendgemaakt: true })).toEqual(['bekendmaking aan de andere ouder']);
    const alleen = [{ ...toetsen[0], antwoord: 'eenhoofdig ouderlijk gezag' } as ToetsBijHandeling];
    expect(openTaken({ ...zaak, toetsen: alleen, bekendgemaakt: true })).toEqual([]);
    const afgesloten = [{ taak: 'bekendmaking aan de andere ouder', tijdstip: '2027-03-15T10:00:00.000Z' }] as const;
    expect(openTaken({ ...zaak, toetsen, bekendgemaakt: true, afgesloten })).toEqual([]);
  });
});

describe('na het sluiten (R-046)', () => {
  const GESLOTEN = '2027-03-22T10:00:00.000Z';
  const LAAT = '2027-03-24T08:00:00.000Z';
  const afgesloten = (tijdstip: string) => [{ taak: 'retourbericht na sluiten', tijdstip }] as const;

  it('alleen een antwoord van de aanbieder dat later kwam, is een taak', () => {
    expect(takenNaSluiten(GESLOTEN, [], [])).toEqual([]);
    expect(takenNaSluiten(GESLOTEN, ['2027-03-16T08:00:00.000Z'], [])).toEqual([]);
    expect(takenNaSluiten(GESLOTEN, ['2027-03-16T08:00:00.000Z', LAAT], [])).toEqual(['retourbericht na sluiten']);
  });

  it('is weg na het afsluiten, tot er weer een antwoord komt', () => {
    expect(takenNaSluiten(GESLOTEN, [LAAT], afgesloten('2027-03-24T09:00:00.000Z'))).toEqual([]);
    const nogEen = [LAAT, '2027-03-25T08:00:00.000Z'];
    expect(takenNaSluiten(GESLOTEN, nogEen, afgesloten('2027-03-24T09:00:00.000Z'))).toHaveLength(1);
  });
});
