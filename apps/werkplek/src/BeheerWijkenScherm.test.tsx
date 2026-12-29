import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import type { Wijkoverzicht } from './bff/wijken';
import { celtekst } from './test/celtekst';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { beheerder, teamleider } from './voorbeelden/ik';
import { wijken, wijkenNogNietIngelezen, wijkenVerouderd } from './voorbeelden/wijken';

// De wijken en hun team op `/beheer/inrichting/wijken` (R-082, ADR-0027). Vóór het opslaan staat er wat er verandert, zonder namen of adressen van
// inwoners; de API toetst alles en weigert met een vaste reden, ook als een collega eerder was.

const bff = gebruikNepBff();
const PAD = '/api/beheer/inrichting/wijken';

const open = () => {
  window.history.replaceState({}, '', '/beheer/inrichting/wijken');
  render(<App />);
};
const klik = (naam: string) => fireEvent.click(screen.getByRole('button', { name: naam }));
const formulier = (wijk: string) => within(screen.getByRole('form', { name: `Team van ${wijk} wijzigen` }));
const team = (wijk: string) => formulier(wijk).getByRole<HTMLSelectElement>('combobox', { name: 'Team' });
const dag = (wijk: string) => formulier(wijk).getByLabelText('Gaat in op', { exact: false, selector: 'input' });
const nakijken = (wijk: string) => fireEvent.click(formulier(wijk).getByRole('button', { name: 'Wijziging nakijken' }));
const posts = (pad: string) => bff.verzoeken.filter((v) => v.methode === 'POST' && v.pad === pad).map((v) => v.body);
const geweigerd =
  (status: 409 | 422, reden: string): Route =>
  () => ({ status, lichaam: { message: reden, error: 'Geweigerd', statusCode: status, reden } });
const rijen = (naam: string) =>
  within(screen.getByRole('table', { name: naam }))
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell').map(celtekst));
const met = (stand: Partial<Wijkoverzicht>) => {
  bff.routes[`GET ${PAD}`] = ok({ ...wijken, ...stand });
};

const openWijk = async (wijk: string) => {
  open();
  fireEvent.click(await screen.findByRole('button', { name: `Team van ${wijk} wijzigen` }));
};
const kijkNa = async (wijk = 'Centrum', keuze = 'team:zuid', ingangsdag = '2026-12-15') => {
  await openWijk(wijk);
  fireEvent.change(team(wijk), { target: { value: keuze } });
  fireEvent.change(dag(wijk), { target: { value: ingangsdag } });
  nakijken(wijk);
};
const vraag = () => screen.findByRole('region', { name: /vanaf .*\?$/ });

beforeEach(() => {
  bff.ingelogd(beheerder);
  met({});
});

describe('de wijken en hun team', () => {
  it('de kop, de weg terug, het doel, de peildatum en waar een melding zonder team heen gaat', async () => {
    open();
    expect(await screen.findByRole('heading', { level: 1, name: 'Wijken' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Terug naar de inrichting' }).getAttribute('href')).toBe(
      '/beheer/inrichting',
    );
    expect(screen.getByRole('link', { name: 'Inrichting' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: inrichting beheren.', { exact: false })).toBeTruthy();
    expect(
      await screen.findByText('De wijken komen uit de tabel van het CBS met peildatum 1 augustus 2026.'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Heeft een wijk geen team, of is de wijk niet te vinden, dan gaat de melding naar Standaardteam.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/ouder dan een jaar/)).toBeNull();
  });

  it('per wijk het team van vandaag en wat er nog ingaat; een wijk buiten de tabel zegt dat', async () => {
    open();
    await screen.findByRole('table', { name: 'Wijken' });
    expect(rijen('Wijken').map((r) => r.slice(0, 2))).toEqual([
      ['Centrum', 'Geen team'],
      ['Havenkwartier', 'Team ZuidVanaf 1 januari 2027: Team Noord'],
      ['Noord', 'Team Noord'],
      ['Oude PolderStaat niet meer in de tabel', 'Team Zuid'],
    ]);
  });

  it('wat er veranderde, de laatste eerst; van een wijk die weg is staat de code er', async () => {
    open();
    await screen.findByRole('table', { name: 'Laatste wijzigingen' });
    expect(rijen('Laatste wijzigingen')).toEqual([
      ['Havenkwartier', 'Naar Team Noord', '1 januari 2027', '13 november 2026 om 15:20', 'Bram Synthetisch'],
      ['Centrum', 'Geplande wijziging ingetrokken', '1 december 2026', '13 november 2026 om 15:15', 'Bram Synthetisch'],
      ['0518Z8', 'Geen team', '12 november 2026', '12 november 2026 om 14:30', '1a2b3c4d-0000-4000-8000-000000000022'],
      [
        'Noord',
        'Naar Team Noord',
        '10 november 2026',
        '10 november 2026 om 09:30',
        'Technisch beheer, buiten de werkplek om',
      ],
    ]);
    expect(screen.queryByText(/Oudere staan hier niet/)).toBeNull();
  });

  it('zijn er oudere wijzigingen, dan staat dat er', async () => {
    met({ meer: true });
    open();
    expect(await screen.findByText('Dit zijn de laatste 4 wijzigingen. Oudere staan hier niet.')).toBeTruthy();
  });

  it('een oude tabel geeft een waarschuwing', async () => {
    met(wijkenVerouderd);
    open();
    expect(
      await screen.findByText(
        'De tabel met wijken is ouder dan een jaar. Van nieuwe adressen is de wijk dan niet bekend. Vraag de leverancier om de nieuwste tabel in te lezen.',
      ),
    ).toBeTruthy();
  });

  it('zonder tabel staat er wat er nodig is, en geen lijst', async () => {
    met(wijkenNogNietIngelezen);
    open();
    expect(
      await screen.findByText(
        'Er is nog geen tabel met wijken. Vraag de leverancier om de tabel van het CBS in te lezen. Tot die tijd gaan alle nieuwe meldingen naar Standaardteam.',
      ),
    ).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText(/peildatum/)).toBeNull();
  });

  it.each([
    [403, 'Alleen een beheerder kan wijken aan een team koppelen.'],
    [500, 'De wijken konden niet worden opgehaald. Vernieuw de pagina om het opnieuw te proberen.'],
  ])('een %s: %s, zonder lijst', async (status, tekst) => {
    bff.routes[`GET ${PAD}`] = () => ({ status });
    open();
    expect((await screen.findByRole('alert')).textContent).toBe(tekst);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('een teamleider: geen scherm, en de werkplek vraagt de API niets', async () => {
    bff.ingelogd(teamleider);
    open();
    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/beheer'))).toEqual([]);
  });
});

describe('een wijk bij een ander team', () => {
  it('het formulier opent onder de wijk, met de focus op de kop, en sluit weer', async () => {
    await openWijk('Centrum');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Team van Centrum wijzigen' })),
    );
    expect([...team('Centrum').options].map((o) => o.text)).toEqual([
      'Kies een team',
      'Team Noord',
      'Team Zuid',
      'Geen team',
    ]);
    klik('Annuleren');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Team van Centrum wijzigen' })),
    );
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('eerst staat er wat er verandert; pas na de bevestiging gaat het weg, met de versie', async () => {
    bff.routes[`POST ${PAD}/0518Z1`] = ok({});
    await kijkNa();
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Centrum naar Team Zuid vanaf 15 december 2026?');
    expect(tekst).toContain('Nieuwe meldingen uit deze wijk gaan vanaf die dag naar Team Zuid.');
    expect(tekst).toContain('Meldingen die er al zijn, blijven bij het team waar ze liggen.');
    expect(tekst).toContain('Team Zuid verdeelt nu niet automatisch: de teamleider wijst elke melding toe.');
    expect(posts(`${PAD}/0518Z1`)).toEqual([]);
    klik('Ja, wijzigen');
    expect(
      await screen.findByText('Vastgelegd: nieuwe meldingen uit Centrum gaan vanaf 15 december 2026 naar Team Zuid.'),
    ).toBeTruthy();
    expect(posts(`${PAD}/0518Z1`)).toEqual([{ team: 'zuid', ingangsdag: '2026-12-15', versie: 0 }]);
    expect(screen.queryByRole('form')).toBeNull();
  });

  it('een team dat automatisch verdeelt, krijgt die waarschuwing niet', async () => {
    await kijkNa('Centrum', 'team:noord');
    expect((await vraag()).textContent).not.toContain('niet automatisch');
  });

  it('zonder team: de meldingen gaan naar het team dat de nieuwe meldingen krijgt', async () => {
    bff.routes[`POST ${PAD}/0518Z3`] = ok({});
    await kijkNa('Noord', 'geen');
    const tekst = (await vraag()).textContent;
    expect(tekst).toContain('Noord bij geen team vanaf 15 december 2026?');
    expect(tekst).toContain('Nieuwe meldingen uit deze wijk gaan vanaf die dag naar Standaardteam.');
    klik('Ja, wijzigen');
    expect(await screen.findByText('Vastgelegd: Noord hoort vanaf 15 december 2026 bij geen team.')).toBeTruthy();
    expect(posts(`${PAD}/0518Z3`)).toEqual([{ team: null, ingangsdag: '2026-12-15', versie: 1 }]);
  });

  it('wat er al gepland staat, zegt de vraag erbij', async () => {
    await kijkNa('Havenkwartier', 'geen', '2027-01-01');
    expect((await vraag()).textContent).toContain('Wat er al voor deze dag gepland staat, vervalt.');
    fireEvent.change(dag('Havenkwartier'), { target: { value: '2026-12-20' } });
    // Een andere dag: de vraag gaat dicht tot er opnieuw is nagekeken.
    expect(screen.queryByRole('region', { name: /vanaf .*\?$/ })).toBeNull();
    nakijken('Havenkwartier');
    expect((await vraag()).textContent).toContain(
      'Op 1 januari 2027 gaat daarna in wat er al gepland staat: Team Noord.',
    );
  });

  it('een wijk die niet meer in de tabel staat, kan alleen nog bij geen team', async () => {
    await openWijk('Oude Polder');
    expect([...team('Oude Polder').options].map((o) => o.text)).toEqual(['Kies een team', 'Geen team']);
  });

  it('een leeg veld: de fout bij het veld, en er gaat niets weg', async () => {
    await openWijk('Centrum');
    nakijken('Centrum');
    expect(await formulier('Centrum').findByText('Kies een team, of kies “Geen team”.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(team('Centrum')));
    fireEvent.change(team('Centrum'), { target: { value: 'team:noord' } });
    nakijken('Centrum');
    expect(await formulier('Centrum').findByText('Vul een bestaande dag in.')).toBeTruthy();
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it.each([
    ['dag in het verleden', 'Kies vandaag of een latere dag.', 'dag'],
    ['niets veranderd', 'Dit is al wat er op die dag geldt.', 'team'],
    [
      'team zonder teamleider',
      'Dit team heeft geen teamleider, dus niemand kan het werk verdelen. Voeg eerst een teamleider toe.',
      'team',
    ],
    ['wijk vervallen', 'Deze wijk staat niet meer in de tabel. Ze kan daarom geen team meer krijgen.', 'team'],
  ])('422 %s: %s, bij het veld', async (reden, tekst, veld) => {
    bff.routes[`POST ${PAD}/0518Z1`] = geweigerd(422, reden);
    await kijkNa();
    await vraag();
    klik('Ja, wijzigen');
    expect((await screen.findByRole('alert')).textContent).toBe(`Er is niets veranderd. ${tekst}`);
    const bij = veld === 'dag' ? dag('Centrum') : team('Centrum');
    await waitFor(() => expect(document.activeElement).toBe(bij));
  });

  it('409: een collega was eerder; de nieuwe stand staat er, met de fout', async () => {
    bff.routes[`POST ${PAD}/0518Z1`] = geweigerd(409, 'intussen gewijzigd');
    await kijkNa();
    await vraag();
    met({
      wijken: wijken.wijken.map((w) =>
        w.wijkcode === '0518Z1' ? { ...w, team: { id: 'noord', naam: 'Team Noord' }, versie: 9 } : w,
      ),
    });
    klik('Ja, wijzigen');
    expect((await screen.findByRole('alert')).textContent).toContain('Een collega wijzigde dit intussen.');
    expect(rijen('Wijken')[0]?.slice(0, 2)).toEqual(['Centrum', 'Team Noord']);
    expect(screen.queryByRole('region', { name: /vanaf .*\?$/ })).toBeNull();
  });
});

describe('wat gepland staat', () => {
  it('intrekken gaat na een vraag, met de versie', async () => {
    bff.routes[`POST ${PAD}/0518Z2/intrekken`] = ok({});
    await openWijk('Havenkwartier');
    klik('Wijziging voor Havenkwartier op 1 januari 2027 intrekken');
    klik('Ja, intrekken');
    expect(await screen.findByText('De wijziging voor Havenkwartier op 1 januari 2027 gaat niet door.')).toBeTruthy();
    expect(posts(`${PAD}/0518Z2/intrekken`)).toEqual([{ ingangsdag: '2027-01-01', versie: 4 }]);
  });
});
