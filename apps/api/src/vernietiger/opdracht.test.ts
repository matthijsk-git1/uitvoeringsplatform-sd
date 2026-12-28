import { describe, expect, it } from 'vitest';
import type { Rondeverslag } from '../archief/application/vernietigronde.js';
import type { GemeenteId } from '../gemeente/gemeente.js';
import { leesOpdracht, objectenregel, registerregel, verslagregels } from './opdracht.js';

const vlietdorp = 'vlietdorp' as GemeenteId;

describe('de opdracht van het beheercommando', () => {
  it('zonder vlag is het een proef: er wordt niets vernietigd', () => {
    expect(leesOpdracht(['vlietdorp'])).toEqual({ gemeente: 'vlietdorp', voerUit: false, zaken: undefined });
  });

  it('alleen met --voer-uit wordt er vernietigd, voor of na de gemeente', () => {
    expect(leesOpdracht(['vlietdorp', '--voer-uit'])).toEqual({
      gemeente: 'vlietdorp',
      voerUit: true,
      zaken: undefined,
    });
    expect(leesOpdracht(['--voer-uit', 'vlietdorp'])).toEqual({
      gemeente: 'vlietdorp',
      voerUit: true,
      zaken: undefined,
    });
  });

  it('met --zaak=<nummer> alleen die zaken', () => {
    expect(leesOpdracht(['vlietdorp', '--zaak=M-1', '--voer-uit', '--zaak=M-2'])).toEqual({
      gemeente: 'vlietdorp',
      voerUit: true,
      zaken: ['M-1', 'M-2'],
    });
  });

  it.each([
    [[]],
    [['--voer-uit']],
    [['vlietdorp', 'heuvelstad']],
    [['vlietdorp', '--voeruit']],
    [['vlietdorp', '--voer-uit', '--voer-uit']],
    [['vlietdorp', '-v']],
    [['vlietdorp', '--zaak=']],
    [['vlietdorp', '--zaak', 'M-1']],
  ])('weigert %j: een tikfout vernietigt niets', (argumenten) => {
    expect(leesOpdracht(argumenten)).toBeUndefined();
  });
});

describe('het verslag op het scherm', () => {
  const verslag: Rondeverslag = {
    gemeente: vlietdorp,
    uitgevoerd: true,
    vernietigd: ['M-1'],
    geweigerd: [
      { zaak: 'M-2', reden: 'geen akkoord', zonderTeamleider: false },
      { zaak: 'M-4', reden: 'geen akkoord', zonderTeamleider: true },
      { zaak: 'M-5', reden: 'niet aan de beurt', zonderTeamleider: false },
    ],
    bezet: ['M-6'],
    uitgesteld: 2,
    documenten: 2,
    personen: 1,
  };

  it('een echte run: per zaak wat er gebeurde, en de telling', () => {
    expect(verslagregels(verslag)).toEqual([
      'vernietigd M-1',
      'geweigerd M-2: geen akkoord',
      'geweigerd M-4: geen akkoord (het team heeft geen teamleider)',
      'geweigerd M-5: niet aan de beurt',
      'bezet M-6: niets veranderd, probeer later opnieuw',
      'uitgesteld 2 zaken: start het commando opnieuw voor de rest',
      'klaar: vernietigd 1 zaak (2 documenten, 1 persoon), geweigerd 3, bezet 1, uitgesteld 2',
    ]);
  });

  it('een proef zegt eerst dat er niets vernietigd wordt, en wat een echte run zou doen', () => {
    expect(
      verslagregels({ ...verslag, uitgevoerd: false, bezet: [], uitgesteld: 0, documenten: 1, personen: 0 }),
    ).toEqual([
      'proef: er wordt niets vernietigd; met --voer-uit wel',
      'zou vernietigen M-1',
      'zou weigeren M-2: geen akkoord',
      'zou weigeren M-4: geen akkoord (het team heeft geen teamleider)',
      'zou weigeren M-5: niet aan de beurt',
      'klaar: zou vernietigen 1 zaak (1 document), geweigerd 3, bezet 0, uitgesteld 0',
    ]);
  });

  it('niets te doen: alleen de telling', () => {
    expect(
      verslagregels({
        gemeente: vlietdorp,
        uitgevoerd: true,
        vernietigd: [],
        geweigerd: [],
        bezet: [],
        uitgesteld: 0,
        documenten: 0,
        personen: 0,
      }),
    ).toEqual(['klaar: vernietigd 0 zaken (0 documenten, 0 personen), geweigerd 0, bezet 0, uitgesteld 0']);
  });
});

describe('de regel over de objectopslag (R-036, ADR-0041 optie 4A)', () => {
  it('na een echte run: aantallen, en de zaken waar het niet lukte op nummer', () => {
    expect(objectenregel({ uitgevoerd: true, zaken: ['M-1'], objecten: 2, versies: 5, mislukt: [] })).toBe(
      'objecten: verwijderd 2 objecten (5 versies), verklaring compleet voor 1 zaak',
    );
    expect(objectenregel({ uitgevoerd: true, zaken: [], objecten: 1, versies: 1, mislukt: ['M-2', 'M-3'] })).toBe(
      'objecten: verwijderd 1 object (1 versie), verklaring compleet voor 0 zaken; niet gelukt bij M-2, M-3: start het commando opnieuw',
    );
  });

  it('als proef: wat nog wacht', () => {
    expect(objectenregel({ uitgevoerd: false, zaken: ['M-1'], objecten: 1, versies: 0, mislukt: [] })).toBe(
      'objecten: 1 object wacht nog op vernietigen, van 1 zaak met een onvolledige verklaring',
    );
    expect(objectenregel({ uitgevoerd: false, zaken: [], objecten: 0, versies: 0, mislukt: [] })).toBe(
      'objecten: 0 objecten wachten nog op vernietigen, van 0 zaken met een onvolledige verklaring',
    );
  });
});

describe('de regel over het vernietigingsregister (AUD-038)', () => {
  it('noemt alleen aantallen', () => {
    expect(registerregel({ verklaringen: 2, objecten: 0 })).toBe(
      'register: bijgewerkt, 2 verklaringen, 0 objecten wachten nog',
    );
    expect(registerregel({ verklaringen: 1, objecten: 1 })).toBe(
      'register: bijgewerkt, 1 verklaring, 1 object wacht nog',
    );
  });
});
