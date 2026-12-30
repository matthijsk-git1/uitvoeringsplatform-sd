import { describe, expect, it, vi } from 'vitest';
import { parseGemeente } from '../../gemeente/gemeente.js';
import { GeheugenGebruiksopslag } from './geheugen-gebruiksopslag.testhulp.js';
import { GebruikTellen } from './gebruik-tellen.js';

// R-087: wat er geteld wordt en wat niet (GC-302, GC-303). Peildatum woensdag 2026-12-30.
const vlietdorp = parseGemeente('vlietdorp', ['vlietdorp']);
const fatima = { id: 'u-fatima', gemeente: vlietdorp, rollen: ['consulent'] };
const farid = { ...fatima, id: 'u-farid' };

function maak(opslag = new GeheugenGebruiksopslag({ aan: true, medewerkers: { consulent: 5, teamleider: 4 } })) {
  const fout = vi.fn();
  return { opslag, fout, tellen: new GebruikTellen(opslag, () => '2026-12-30T10:15:00Z', { fout }) };
}

describe('gebruik tellen', () => {
  it('GC-302: begonnen, tegengehouden en gestopt, elk als een aantal in de week', async () => {
    const { opslag, tellen } = maak();

    await tellen.tel(fatima, { soort: 'geopend', scherm: '/meldingen/:id/besluit' });
    await tellen.tel(fatima, { soort: 'begonnen', formulier: 'besluit' });
    await tellen.tel(fatima, { soort: 'tegengehouden', formulier: 'besluit', bij: 'motivering te lang' });
    await tellen.tel(fatima, { soort: 'gestopt', formulier: 'besluit', bij: 'motivering' });
    await tellen.tel(farid, { soort: 'begonnen', formulier: 'besluit' });

    expect(opslag.tellers).toEqual({
      '2026-12-28 geopend /meldingen/:id/besluit ': 1,
      '2026-12-28 begonnen besluit ': 2,
      '2026-12-28 tegengehouden besluit motivering te lang': 1,
      '2026-12-28 gestopt besluit motivering': 1,
    });
  });

  it('wie het was, gaat nooit naar de opslag', async () => {
    const { opslag, tellen } = maak();
    const telOp = vi.spyOn(opslag, 'telOp');

    await tellen.tel(fatima, { soort: 'begonnen', formulier: 'besluit' });

    expect(telOp).toHaveBeenCalledOnce();
    expect(JSON.stringify(telOp.mock.calls)).not.toContain('fatima');
  });

  it('GC-303: bij minder dan vijf medewerkers met de rol telt er niets, ook niet voor later', async () => {
    const { opslag, tellen } = maak();
    const teamleider = { ...fatima, rollen: ['teamleider'] };

    expect(await tellen.stand(teamleider)).toEqual({ tellen: false });
    await tellen.tel(teamleider, { soort: 'geopend', scherm: '/team' });
    expect(opslag.tellers).toEqual({});

    expect(await tellen.stand(fatima)).toEqual({ tellen: true });
    await tellen.tel(fatima, { soort: 'geopend', scherm: '/taken' });
    expect(opslag.tellers).toEqual({ '2026-12-28 geopend /taken ': 1 });
  });

  it('staat het uit, dan telt er niets en is er verder niets gevraagd', async () => {
    const opslag = new GeheugenGebruiksopslag({ aan: false, medewerkers: { consulent: 50 } });
    const medewerkers = vi.spyOn(opslag, 'medewerkersMet');
    const { tellen } = maak(opslag);

    expect(await tellen.stand(fatima)).toEqual({ tellen: false });
    await tellen.tel(fatima, { soort: 'begonnen', formulier: 'besluit' });

    expect(opslag.tellers).toEqual({});
    expect(medewerkers).not.toHaveBeenCalled();
  });

  it('een scherm van een rol die de gebruiker niet heeft, telt niet: wie dat opent, zit niet in de groep', async () => {
    const { opslag, tellen } = maak();

    await tellen.tel({ ...fatima, rollen: ['toetser'] }, { soort: 'geopend', scherm: '/meldingen/:id' });

    expect(opslag.tellers).toEqual({});
    expect(await tellen.stand({ ...fatima, rollen: ['toetser'] })).toEqual({ tellen: false });
  });

  it('wie meer rollen heeft, telt mee voor de rol met genoeg medewerkers', async () => {
    const { tellen } = maak();
    expect(await tellen.stand({ ...fatima, rollen: ['teamleider', 'consulent'] })).toEqual({ tellen: true });
  });

  it('wat ouder is dan dertien maanden, gaat weg', async () => {
    const { opslag, tellen } = maak();
    opslag.tellers['2025-11-17 begonnen besluit '] = 3;
    opslag.tellers['2025-11-24 begonnen besluit '] = 4;

    await tellen.tel(fatima, { soort: 'begonnen', formulier: 'besluit' });

    expect(opslag.tellers).toEqual({ '2025-11-24 begonnen besluit ': 4, '2026-12-28 begonnen besluit ': 1 });
  });

  it('hapert de database, dan gaat het werk door, met een regel in de log zonder wie of wat', async () => {
    const oorzaak = new Error('geen verbinding');
    const opslag = new GeheugenGebruiksopslag({ aan: true, medewerkers: { consulent: 5 } });
    vi.spyOn(opslag, 'staatAan').mockRejectedValue(oorzaak);
    const { fout, tellen } = maak(opslag);

    await expect(tellen.stand(fatima)).resolves.toEqual({ tellen: false });
    await expect(tellen.tel(fatima, { soort: 'begonnen', formulier: 'besluit' })).resolves.toBeUndefined();

    expect(fout.mock.calls).toEqual([
      [vlietdorp, 'nakijken of gebruik telt mislukt', oorzaak],
      [vlietdorp, 'gebruik tellen mislukt', oorzaak],
    ]);
  });
});
