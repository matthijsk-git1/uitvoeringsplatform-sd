import { describe, expect, it } from 'vitest';
import { ROLLEN_IN_EEN_TEAM } from '../../autorisatie/domain/teamrollen.js';
import { kalenderdatum } from '../../kalender/domain/kalenderdatum.js';
import { bewaardVanaf, FORMULIEREN, magTellen, SCHERMEN, SOORTEN, tellerVan, weekVan } from './gebruik.js';

// R-087 (docs/context/wmo-melding/regels.md): wat er te tellen is, vanaf hoeveel medewerkers, en hoe grof.

describe('welke teller bij een gebeurtenis hoort', () => {
  it('een scherm telt bij de rol die het gebruikt', () => {
    expect(tellerVan({ soort: 'geopend', scherm: '/meldingen/:id/verslag' })).toEqual({
      rol: 'consulent',
      teller: { soort: 'geopend', onderwerp: '/meldingen/:id/verslag', bij: '' },
    });
    expect(tellerVan({ soort: 'geopend', scherm: '/bijstand/team' })?.rol).toBe('inkomensteamleider');
  });

  it('een formulier begonnen, opgeslagen, gestopt en tegengehouden', () => {
    expect(tellerVan({ soort: 'begonnen', formulier: 'besluit' })).toEqual({
      rol: 'consulent',
      teller: { soort: 'begonnen', onderwerp: 'besluit', bij: '' },
    });
    expect(tellerVan({ soort: 'opgeslagen', formulier: 'jeugdbesluit' })?.rol).toBe('jeugdconsulent');
    expect(tellerVan({ soort: 'gestopt', formulier: 'besluit', bij: 'motivering' })?.teller.bij).toBe('motivering');
    expect(tellerVan({ soort: 'tegengehouden', formulier: 'besluit', bij: 'motivering te lang' })?.teller).toEqual({
      soort: 'tegengehouden',
      onderwerp: 'besluit',
      bij: 'motivering te lang',
    });
  });

  it.each([
    ['een adres met een zaak erin', { soort: 'geopend', scherm: '/meldingen/M-1' }],
    ['een scherm van de beheerder', { soort: 'geopend', scherm: '/beheer' }],
    ['een onbekend formulier', { soort: 'begonnen', formulier: 'Kees Synthetisch' }],
    ['een naam uit de taal zelf', { soort: 'begonnen', formulier: 'constructor' }],
    ['een onbekend onderdeel', { soort: 'gestopt', formulier: 'besluit', bij: 'Kees Synthetisch' }],
  ] as const)('%s telt niet', (_wat, gebeurtenis) => {
    expect(tellerVan(gebeurtenis)).toBeNull();
  });

  it('een onbekende reden, of een van een ander formulier, telt als anders: nooit de tekst zelf', () => {
    for (const bij of ['Kees Synthetisch', 'geen Nederlands telefoonnummer']) {
      expect(tellerVan({ soort: 'tegengehouden', formulier: 'besluit', bij })?.teller.bij).toBe('anders');
    }
  });

  it('de lijsten: elk scherm één keer, alleen vormen van een adres, en namen die in de database passen', () => {
    const schermen = Object.values(SCHERMEN).flat();
    expect(new Set(schermen).size).toBe(schermen.length);
    expect(Object.keys(SCHERMEN).sort()).toEqual([...ROLLEN_IN_EEN_TEAM].sort());
    const namen = [
      ...schermen,
      ...Object.entries(FORMULIEREN).flatMap(([naam, f]) => [naam, ...f.onderdelen, ...f.redenen]),
    ];
    expect(namen.filter((n) => n.length < 1 || n.length > 100)).toEqual([]);
    expect(SOORTEN).toHaveLength(5);
  });
});

describe('wanneer het telt', () => {
  it('pas vanaf vijf medewerkers, en alleen als het aan staat (GC-303)', () => {
    expect([magTellen(true, 4), magTellen(true, 5), magTellen(false, 50)]).toEqual([false, true, false]);
  });

  it('preciezer dan de week staat nergens: elke dag van een week geeft dezelfde maandag', () => {
    const maandag = kalenderdatum('2026-12-28');
    for (const dag of ['2026-12-28', '2026-12-30', '2027-01-01', '2027-01-03']) {
      expect(weekVan(kalenderdatum(dag))).toBe(maandag);
    }
    expect(weekVan(kalenderdatum('2027-01-04'))).toBe('2027-01-04');
  });

  it('een teller blijft dertien maanden staan', () => {
    expect(bewaardVanaf(kalenderdatum('2026-12-30'))).toBe('2025-11-24');
  });
});
