import { describe, expect, it } from 'vitest';
import { REDENEN_DIE_VANZELF_VERDWIJNEN } from './aanbiedertoewijzing.js';
import { afTeSluiten, openTaken, openTakenNaVerwijzing, type ToetsBijHandeling, takenNaSluiten } from './taken.js';

// R-039 en R-040 De open taken van een aanvraag: afgeleid, nooit opgeslagen (ADR-0029).
const zaak = {
  andereOuderNodig: true,
  laatsteUitkomst: undefined,
  leeftijd: 10,
  toetsen: [],
  teruggestuurd: false,
  opnieuwAanbieden: false,
  teVersturen: false,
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

  it('de gemeente wijzigde de ondertekening na het aanbieden: een taak tot er opnieuw is aangeboden, die niemand met de hand dichtdoet', () => {
    expect(openTaken({ ...zaak, opnieuwAanbieden: true })).toEqual(['besluit opnieuw aanbieden']);
    expect(afTeSluiten('besluit opnieuw aanbieden')).toBeUndefined();
  });

  it('teruggestuurd: een taak tot er opnieuw is aangeboden, die niemand met de hand dichtdoet (AUD-066)', () => {
    expect(openTaken({ ...zaak, teruggestuurd: true })).toEqual(['besluit teruggestuurd']);
    expect(afTeSluiten('besluit teruggestuurd')).toBeUndefined();
  });

  it('vastgesteld voor de post: een taak tot het besluit is verstuurd, die niemand met de hand dichtdoet', () => {
    expect(openTaken({ ...zaak, teVersturen: true })).toEqual(['besluit versturen']);
    expect(afTeSluiten('besluit versturen')).toBeUndefined();
  });

  it('een taak over een bericht dat nog wacht, doet niemand met de hand dicht; de andere over de toewijzing wel', () => {
    for (const reden of REDENEN_DIE_VANZELF_VERDWIJNEN) expect(afTeSluiten(`toewijzing: ${reden}`)).toBeUndefined();
    for (const reden of ['afgekeurd', 'uitgebleven', 'niet via het berichtenverkeer', 'bericht niet geldig']) {
      expect(afTeSluiten(`toewijzing: ${reden}`)).toBe('toewijzing');
    }
  });

  it('een geweigerde brief telt als een veranderde bevoegdheid', () => {
    const geweigerd = toets('brief openen', 'niet bevoegd', '2027-03-16T09:00:00.000Z');
    expect(openTaken({ ...zaak, toetsen: [geweigerd] })).toEqual(['bevoegdheid veranderd']);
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

describe('de open taken na een verwijzing (R-113, R-114)', () => {
  const ZAAK = {
    teruggestuurd: false,
    opnieuwAanbieden: false,
    teVersturen: false,
    bekendgemaakt: false,
    toewijzing: null,
    buitenDezeRonde: false,
    gezagOnzeker: false,
    geblokkeerd: false,
  };

  it('geen, en elke reden een eigen taak', () => {
    expect(openTakenNaVerwijzing(ZAAK)).toEqual([]);
    const alles = { ...ZAAK, buitenDezeRonde: true, gezagOnzeker: true, geblokkeerd: true, teVersturen: true };
    expect(openTakenNaVerwijzing(alles)).toEqual([
      'buiten het platform afhandelen',
      'gezag vaststellen',
      'blokkade bij een ouder',
      'besluit versturen',
    ]);
  });

  it('na het bekendmaken telt alleen nog de toewijzing', () => {
    const na = { ...ZAAK, gezagOnzeker: true, geblokkeerd: true, bekendgemaakt: true };
    expect(openTakenNaVerwijzing(na)).toEqual([]);
    expect(openTakenNaVerwijzing({ ...na, toewijzing: 'bericht niet geldig' })).toEqual([
      'toewijzing: bericht niet geldig',
    ]);
  });
});

describe('na het sluiten (R-046)', () => {
  it('alleen een antwoord van de aanbieder dat er bij het sluiten nog niet was, is een taak', () => {
    expect(takenNaSluiten(0, [0])).toEqual([]);
    expect(takenNaSluiten(1, [1])).toEqual([]);
    expect(takenNaSluiten(2, [1])).toEqual(['retourbericht na sluiten']);
  });

  it('is weg na het afsluiten, tot er weer een antwoord komt', () => {
    expect(takenNaSluiten(1, [0, 1])).toEqual([]);
    expect(takenNaSluiten(2, [0, 1])).toEqual(['retourbericht na sluiten']);
    expect(takenNaSluiten(2, [0, 1, 2])).toEqual([]);
  });
});
