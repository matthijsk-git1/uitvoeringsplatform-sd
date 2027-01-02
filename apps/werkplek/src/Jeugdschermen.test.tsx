import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import {
  beheerder,
  consulent,
  consulentInTweeDomeinen,
  jeugdconsulent,
  jeugdteamleider,
  teamleider,
} from './voorbeelden/ik';
import { naarJelle } from './voorbeelden/jeugd-toegewezen';
import { geenJeugdteams, groteJeugdteams, jeugdteams, jeugdteamZonderWerk } from './voorbeelden/jeugdteams';
import { groteJeugdwerkvoorraad, jeugdwerkvoorraad, legeJeugdwerkvoorraad } from './voorbeelden/jeugdwerkvoorraad';
import { jeugdzaak, jeugdzaakInBehandeling } from './voorbeelden/jeugdzaak';
import { werkvoorraad } from './voorbeelden/werkvoorraad';

// Jeugd in de werkplek (R-041 van jeugd, ADR-0042): de werkvoorraad en de zaak van de jeugdconsulent, het team van de
// jeugdteamleider, en de grens met de Wmo in de kop en in de adressen. Wat mag, beslist de API; hier wat het scherm vraagt
// en toont.

const bff = gebruikNepBff();

const WERKVOORRAAD = 'GET /api/jeugd/werkvoorraad';
const ZAAK = 'GET /api/jeugd/aanvragen/JA-1';
const OPPAKKEN = 'POST /api/jeugd/aanvragen/JA-1/oppakken';
const TEAMS = 'GET /api/jeugd/teams';
const TOEWIJZEN = 'POST /api/jeugd/aanvragen/JA-1/toewijzen';
const HERVERDELEN = 'POST /api/jeugd/aanvragen/JA-2/toewijzen';

const open = (adres: string) => {
  window.history.replaceState({}, '', adres);
  return render(<App />);
};
const geweigerd =
  (status: number, reden: string): Route =>
  () => ({ status, lichaam: { message: 'Geweigerd', statusCode: status, reden } });
/** De tekst per cel, met het label dat op een smal scherm voor de waarde staat. */
const cellen = (rij: HTMLElement) =>
  within(rij)
    .getAllByRole('cell')
    .map((c) => c.textContent);
const links = (navigatie = 'Werkplek') =>
  within(screen.getByRole('navigation', { name: navigatie }))
    .getAllByRole('link')
    .map((l) => [l.textContent, l.getAttribute('href')]);
const lichaamVan = (route: string) => bff.verzoeken.find((v) => `${v.methode} ${v.pad}` === route)?.body;

beforeEach(() => {
  bff.ingelogd(jeugdconsulent);
  bff.routes[WERKVOORRAAD] = ok(jeugdwerkvoorraad);
  bff.routes[ZAAK] = ok(jeugdzaak);
  bff.routes[TEAMS] = ok(jeugdteams);
});

describe('de werkvoorraad van de jeugdconsulent', () => {
  it('is het startscherm: de aanvragen in de volgorde van de API, met het doel erboven', async () => {
    open('/');

    const tabel = await screen.findByRole('table', { name: /^Werkvoorraad Jeugd/ });
    expect(within(tabel).getAllByRole('row').slice(1).map(cellen)).toEqual([
      [
        '2026-000042',
        'let op, nog 14 dagen',
        'Besluit uiterlijk 30 maart 2027',
        'Wacht op jou',
        'Voorziening ambulante jeugdhulp',
        'Open taken Andere ouder',
        'Stand in behandeling',
        '',
      ],
      [
        '2026-000041',
        'ruim, nog 20 dagen',
        'Besluit uiterlijk 5 april 2027',
        'Wacht op jou',
        'Voorziening ambulante jeugdhulp',
        'Open taken geen',
        'Stand toegewezen',
        'Oppakken',
      ],
      [
        '2026-000049',
        'Ontvangen op 20 december 2028. De uiterste datum van het besluit is voor deze aanvraag niet te berekenen.',
        'Besluit uiterlijk onbekend',
        'Wacht op jou',
        'Voorziening ambulante jeugdhulp',
        'Open taken geen',
        'Stand toegewezen',
        'Oppakken',
      ],
    ]);
    expect(within(tabel).getByRole('link', { name: '2026-000041' }).getAttribute('href')).toBe('/jeugd/aanvragen/JA-1');
    expect(screen.getByText('Doel: jeugdhulp beoordelen.')).toBeTruthy();
    expect(screen.getByText('Vlietdorp · Werkplek Jeugd')).toBeTruthy();
    expect(links()).toEqual([['Mijn werkvoorraad', '/jeugd']]);
  });

  it('oppakken: met de CSRF-header, de lijst opnieuw, en de focus op de aanvraag', async () => {
    bff.routes[OPPAKKEN] = () => {
      bff.routes[WERKVOORRAAD] = ok(
        jeugdwerkvoorraad.map((a) => (a.id === 'JA-1' ? { ...a, stand: 'in behandeling' } : a)),
      );
      return { status: 200, lichaam: { id: 'JA-1', stand: 'in behandeling' } };
    };
    open('/jeugd');
    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken aanvraag 2026-000041' }));

    expect(await screen.findByText('Aanvraag 2026-000041 is opgepakt en staat nu in behandeling.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Oppakken aanvraag 2026-000041' })).toBeNull();
    expect(bff.verzoeken.find((v) => v.methode === 'POST')?.headers.get('x-werkplek')).toBe('1');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: '2026-000041' })));
  });

  it('is de aanvraag intussen herverdeeld, dan zegt het scherm dat en staat ze er niet meer', async () => {
    bff.routes[OPPAKKEN] = () => {
      bff.routes[WERKVOORRAAD] = ok(legeJeugdwerkvoorraad);
      return { status: 404 };
    };
    open('/jeugd');
    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken aanvraag 2026-000041' }));

    expect(await screen.findByText('Aanvraag 2026-000041 is niet (meer) aan jou toegewezen.')).toBeTruthy();
    expect(screen.getByText('Er zijn geen aanvragen voor jeugdhulp aan jou toegewezen.')).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')));
  });

  it('niet op te halen: een fout, geen lege lijst', async () => {
    bff.routes[WERKVOORRAAD] = () => ({ status: 500 });
    open('/jeugd');
    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
    expect(screen.queryByText(/geen aanvragen/)).toBeNull();
  });
});

describe('zoeken, filters en bladeren in de lijsten van Jeugd (AUD-063, AUD-068)', () => {
  const nummers = () =>
    within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((rij) => cellen(rij)[0]?.slice(0, '2026-000000'.length));
  const kies = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
  const zoek = (value: string) =>
    fireEvent.change(screen.getByRole('searchbox', { name: 'Zoek op zaaknummer' }), { target: { value } });

  it('de eigen werkvoorraad: de termijn met aantallen, de stand en het nummer, zonder nieuw verzoek', async () => {
    bff.routes[WERKVOORRAAD] = ok(groteJeugdwerkvoorraad);
    open('/jeugd');
    expect(await screen.findByText(/^20 aanvragen, eerst wat het eerst besloten moet zijn/)).toBeTruthy();
    const aantal = bff.verzoeken.length;
    expect(screen.getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual([
      ' Alle 20',
      ' Verstreken 1',
      ' Vandaag 1',
      ' Let op 1',
    ]);
    expect(nummers()).toHaveLength(15);
    fireEvent.click(screen.getByRole('button', { name: 'Volgende' }));
    expect(nummers()).toEqual(groteJeugdwerkvoorraad.slice(15).map((a) => a.zaaknummer));
    expect(within(screen.getByRole('table')).getByText('geen lopende termijn')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: /^Verstreken/ }));
    expect(nummers()).toEqual(['2026-000101']);
    kies('Stand', 'gesloten');
    expect(screen.getByText(/^Geen aanvragen met deze filters/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Alles wissen' }));
    expect(document.activeElement).toBe(screen.getByRole('searchbox'));
    zoek('2026-103');
    expect(nummers()).toEqual(['2026-000103']);
    expect(bff.verzoeken).toHaveLength(aantal);
    expect(window.location.href).not.toContain('103');
  });

  it('de uitleg bij alle termijnen met één klik', async () => {
    open('/jeugd');
    expect(await screen.findByText('let op, nog 14 dagen')).toBeTruthy();
    expect(screen.queryByText(/acht weken na de aanvraag/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Toon uitleg bij de termijnen' }));
    expect(screen.getAllByText(/acht weken na de aanvraag/)).toHaveLength(2);
  });

  it('AUD-065: filtert op wie aan zet is, bij de consulent en bij de teamleider (R-041 van jeugd)', async () => {
    bff.routes[WERKVOORRAAD] = ok(groteJeugdwerkvoorraad);
    const lijst = open('/jeugd');
    const eigen = await screen.findByRole('combobox', { name: 'Wacht op' });
    expect(
      within(eigen)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Iedereen', 'Jou (17)', 'Besluitvormer (3)', 'Aanbieder (0)', 'Ouder (0)']);
    fireEvent.change(eigen, { target: { value: 'besluitvormer' } });
    expect(screen.getByText(/^3 van 20 aanvragen/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Alles wissen' }));
    expect(screen.getByText(/^20 aanvragen/)).toBeTruthy();
    lijst.unmount();

    bff.ingelogd(jeugdteamleider);
    bff.routes[TEAMS] = ok(groteJeugdteams);
    open('/jeugd/team');
    await screen.findByRole('table');
    kies('Wacht op', 'teamleider');
    expect(screen.getByText(/^10 van 20 aanvragen/)).toBeTruthy();
    kies('Consulent', 'J-1');
    expect(screen.getByRole('option', { name: 'Teamleider (0)' })).toBeTruthy();
  });

  it('het team: twee teams in één lijst op beslisdatum, met zoeken en filters op team, termijn en consulent', async () => {
    bff.ingelogd(jeugdteamleider);
    bff.routes[TEAMS] = ok(groteJeugdteams);
    open('/jeugd/team');
    expect(await screen.findByText(/^20 aanvragen/)).toBeTruthy();
    const aantal = bff.verzoeken.length;
    expect(nummers()).toEqual(groteJeugdwerkvoorraad.slice(0, 15).map((a) => a.zaaknummer));
    fireEvent.click(screen.getByRole('button', { name: 'Volgende' }));
    // Zonder einddatum bijna onderaan, en besloten onderaan.
    expect(nummers()).toEqual(groteJeugdwerkvoorraad.slice(15).map((a) => a.zaaknummer));
    kies('Team', 'jeugd-oost');
    kies('Consulent', 'J-3');
    expect(screen.getByRole('option', { name: 'Joost Synthetisch (5)' })).toBeTruthy();
    kies('Termijn', 'vandaag');
    expect(nummers()).toEqual(['2026-000102']);
    fireEvent.click(screen.getByRole('button', { name: 'Filters wissen' }));
    zoek('000101');
    expect(nummers()).toEqual(['2026-000101']);
    expect(bff.verzoeken).toHaveLength(aantal);
  });

  it('valt een toegewezen aanvraag buiten het filter, dan is er een weg naar haar regel', async () => {
    bff.ingelogd(jeugdteamleider);
    bff.routes[TOEWIJZEN] = () => {
      bff.routes[TEAMS] = ok(
        jeugdteams.map((t) => ({
          ...t,
          aanvragen: t.aanvragen.map((a) => (a.id === 'JA-1' ? { ...a, consulent: 'J-2' } : a)),
        })),
      );
      return { status: 200, lichaam: naarJelle };
    };
    open('/jeugd/team');
    await screen.findByRole('table');
    kies('Consulent', 'niemand');
    fireEvent.click(screen.getByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }));
    const f = screen.getByRole('form', { name: 'Aanvraag 2026-000041 toewijzen' });
    fireEvent.change(within(f).getByRole('combobox', { name: 'Consulent' }), { target: { value: 'J-2' } });
    fireEvent.click(within(f).getByRole('button', { name: 'Bevestigen' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Toon 2026-000041 in de lijst' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Herverdelen aanvraag 2026-000041' })),
    );
  });
});

describe('één aanvraag', () => {
  it('de hulpvraag, het kind, de aanvrager en de beslistermijn; openen pakt niet op', async () => {
    open('/jeugd/aanvragen/JA-1');

    expect(await screen.findByText(String(jeugdzaak.hulpvraag))).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: 'Aanvraag 2026-000041' })).toBeTruthy();
    expect(screen.getByText('Kind: Kai Synthetisch, 7 jaar · aangevraagd door Olga Synthetisch')).toBeTruthy();
    for (const tekst of ['8 februari 2027', '5 april 2027']) {
      expect(screen.getByText(tekst)).toBeTruthy();
    }
    expect(screen.getByText(jeugdzaak.beslissing.uitleg)).toBeTruthy();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.methode)).toEqual(['GET']);
  });

  it('oppakken: in behandeling, zonder knop, met de focus op het bericht', async () => {
    bff.routes[OPPAKKEN] = () => {
      bff.routes[ZAAK] = ok(jeugdzaakInBehandeling);
      return { status: 200, lichaam: { id: 'JA-1', stand: 'in behandeling' } };
    };
    open('/jeugd/aanvragen/JA-1');
    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken aanvraag 2026-000041' }));

    expect(await screen.findByText('Aanvraag 2026-000041 is opgepakt en staat nu in behandeling.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: /^Oppakken/ })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')));
  });

  it.each([
    ['een jeugdconsulent bij wie ze niet ligt', jeugdconsulent],
    ['een jeugdteamleider', jeugdteamleider],
    ['een consulent van de Wmo', consulent],
    ['een beheerder', beheerder],
  ])('%s: de API beslist (404), en het scherm zegt niet welke van de twee', async (_omschrijving, ik) => {
    bff.ingelogd(ik);
    bff.routes[ZAAK] = () => ({ status: 404 });
    open('/jeugd/aanvragen/JA-1');

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Deze aanvraag is niet gevonden of niet aan jou toegewezen.',
    );
    // De poging gaat naar de API, zodat ze in de audittrail komt.
    expect(bff.verzoeken.some((v) => v.pad === '/api/jeugd/aanvragen/JA-1')).toBe(true);
  });
});

describe('het team van de jeugdteamleider', () => {
  beforeEach(() => bff.ingelogd(jeugdteamleider));

  it('is het startscherm: de aanvragen met stand en consulent op naam, zonder inhoud en zonder link', async () => {
    open('/');

    const tabel = await screen.findByRole('table', { name: /^Teamwerkvoorraad Jeugd/ });
    expect(within(tabel).getAllByRole('row').slice(1).map(cellen)).toEqual([
      [
        '2026-000042Team Jeugd',
        'let op, nog 14 dagen',
        'Besluit uiterlijk 30 maart 2027',
        'Wacht op consulent',
        'Stand in behandeling',
        'Consulent Jasmijn Synthetisch',
        'Herverdelen',
      ],
      [
        '2026-000041Team Jeugd',
        'ruim, nog 20 dagen',
        'Besluit uiterlijk 5 april 2027',
        'Wacht op teamleider',
        'Stand nog niet toegewezen',
        'Consulent niet toegewezen',
        'Toewijzen',
      ],
    ]);
    expect(within(tabel).queryByRole('link')).toBeNull();
    expect(screen.getByText('Doel: jeugd werk verdelen.')).toBeTruthy();
    expect(links()).toEqual([
      ['Teamwerkvoorraad', '/jeugd/team'],
      ['Werk overdragen', '/jeugd/team/overdragen'],
    ]);
  });

  it('toewijzen: alleen de consulent, geen reden; daarna de lijst opnieuw en naar wie', async () => {
    bff.routes[TOEWIJZEN] = ok(naarJelle);
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }));

    const f = screen.getByRole('form', { name: 'Aanvraag 2026-000041 toewijzen' });
    expect(within(f).queryByRole('combobox', { name: 'Reden' })).toBeNull();
    expect(within(f).queryByRole('textbox', { name: 'Toelichting' })).toBeNull();
    fireEvent.change(within(f).getByRole('combobox', { name: 'Consulent' }), { target: { value: 'J-2' } });
    fireEvent.click(within(f).getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText('Aanvraag 2026-000041 is toegewezen aan Jelle Synthetisch.')).toBeTruthy();
    expect(lichaamVan(TOEWIJZEN)).toEqual({ van: null, naar: 'J-2' });
    expect(bff.verzoeken.filter((v) => v.pad === '/api/jeugd/teams')).toHaveLength(2);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Toewijzen aanvraag 2026-000041' })),
    );
  });

  it('herverdelen: met een reden, en bij wie de aanvraag lag', async () => {
    bff.routes[HERVERDELEN] = ok({ id: 'JA-2', consulent: 'J-2' });
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Herverdelen aanvraag 2026-000042' }));

    const f = screen.getByRole('form', { name: 'Aanvraag 2026-000042 herverdelen' });
    const consulenten = within(f).getByRole('combobox', { name: 'Consulent' });
    expect(
      within(consulenten).getByRole('option', { name: 'Jasmijn Synthetisch (heeft deze aanvraag nu)' }),
    ).toBeTruthy();
    fireEvent.change(consulenten, { target: { value: 'J-2' } });
    fireEvent.change(within(f).getByRole('combobox', { name: 'Reden' }), { target: { value: 'afwezig' } });
    fireEvent.click(within(f).getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText('Aanvraag 2026-000042 is toegewezen aan Jelle Synthetisch.')).toBeTruthy();
    expect(lichaamVan(HERVERDELEN)).toEqual({ van: 'J-1', naar: 'J-2', reden: 'afwezig' });
  });

  it('naar een ander Jeugdteam: altijd een reden, ook als nog niemand de aanvraag heeft (AUD-017)', async () => {
    const NAAR_TEAM = 'POST /api/jeugd/aanvragen/JA-1/ander-team';
    bff.routes[NAAR_TEAM] = () => {
      bff.routes[TEAMS] = ok(jeugdteams.map((t) => ({ ...t, aanvragen: t.aanvragen.filter((a) => a.id !== 'JA-1') })));
      return { status: 200, lichaam: { id: 'JA-1', team: 'jeugd-oost' } };
    };
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }));
    const f = within(screen.getByRole('form', { name: 'Aanvraag 2026-000041 toewijzen' }));
    expect(f.queryByRole('combobox', { name: 'Reden' })).toBeNull();
    fireEvent.click(f.getByRole('radio', { name: 'Naar een ander team' }));
    fireEvent.change(f.getByRole('combobox', { name: 'Team' }), { target: { value: 'jeugd-oost' } });
    fireEvent.change(f.getByRole('combobox', { name: 'Reden' }), { target: { value: 'te hoge belasting' } });
    expect(
      f.getByText('Team Jeugd kan daarna niet meer bij de aanvraag. De termijn van het besluit loopt door.'),
    ).toBeTruthy();
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(
      await screen.findByText(
        'Aanvraag 2026-000041 ligt nu bij Team Jeugd Oost. De teamleider van dat team wijst haar toe.',
      ),
    ).toBeTruthy();
    expect(lichaamVan(NAAR_TEAM)).toEqual({ van: null, naar: 'jeugd-oost', reden: 'te hoge belasting' });
  });

  it('terug naar een consulent zonder reden: een getypte toelichting gaat niet ongezien mee', async () => {
    bff.routes[TOEWIJZEN] = ok(naarJelle);
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }));
    const f = within(screen.getByRole('form', { name: 'Aanvraag 2026-000041 toewijzen' }));
    fireEvent.click(f.getByRole('radio', { name: 'Naar een ander team' }));
    fireEvent.change(f.getByRole('textbox', { name: 'Toelichting' }), { target: { value: 'Synthetisch.' } });
    fireEvent.click(f.getByRole('radio', { name: 'Naar een consulent van Team Jeugd' }));
    fireEvent.change(f.getByRole('combobox', { name: 'Consulent' }), { target: { value: 'J-2' } });
    fireEvent.click(f.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText('Aanvraag 2026-000041 is toegewezen aan Jelle Synthetisch.')).toBeTruthy();
    expect(lichaamVan(TOEWIJZEN)).toEqual({ van: null, naar: 'J-2' });
  });

  it('met een toelichting: een waarschuwing bij vertrek, en een andere regel wist haar niet (AUD-021)', async () => {
    const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Herverdelen aanvraag 2026-000042' }));
    const f = screen.getByRole('form', { name: 'Aanvraag 2026-000042 herverdelen' });
    expect(vraagt()).toBe(false);
    fireEvent.change(within(f).getByRole('textbox', { name: 'Toelichting' }), { target: { value: 'Synthetisch.' } });
    expect(vraagt()).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }));
    expect(screen.queryByRole('form', { name: 'Aanvraag 2026-000041 toewijzen' })).toBeNull();
    expect(f.isConnected).toBe(true);

    fireEvent.click(within(f).getByRole('button', { name: 'Annuleren' }));
    expect(vraagt()).toBe(false);
  });

  it.each([
    ['consulent ontbreekt', 'Kies een consulent.'],
    ['reden ontbreekt', 'Kies een reden.'],
    ['nieuwe consulent is dezelfde als de huidige', 'Deze consulent heeft de aanvraag al. Kies een andere.'],
  ])('een weigering van de API (422, %s) staat bij het veld', async (reden, tekst) => {
    bff.routes[HERVERDELEN] = geweigerd(422, reden);
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Herverdelen aanvraag 2026-000042' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));

    expect(await screen.findByText(tekst)).toBeTruthy();
    expect(screen.getByRole('form', { name: 'Aanvraag 2026-000042 herverdelen' })).toBeTruthy();
  });

  it('een verouderde lijst (409): niet gedaan, en bij wie ze nu ligt', async () => {
    bff.routes[TOEWIJZEN] = () => {
      bff.routes[TEAMS] = ok(
        jeugdteams.map((t) => ({
          ...t,
          aanvragen: t.aanvragen.map((a) => (a.id === 'JA-1' ? { ...a, stand: 'toegewezen', consulent: 'J-1' } : a)),
        })),
      );
      return geweigerd(409, 'toewijzing veranderd')();
    };
    open('/jeugd/team');
    fireEvent.click(await screen.findByRole('button', { name: 'Toewijzen aanvraag 2026-000041' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bevestigen' }));

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Toewijzen van aanvraag 2026-000041 is niet gedaan: de aanvraag ligt intussen bij een andere consulent. ' +
        'De lijst is opnieuw opgehaald. Huidige toewijzing: Jasmijn Synthetisch.',
    );
  });

  it('geen werk, geen team en niet op te halen: elk een eigen zin', async () => {
    bff.routes[TEAMS] = ok(jeugdteamZonderWerk);
    const { unmount } = render(<App />);
    expect(await screen.findByText('Er liggen geen aanvragen bij jouw teams.')).toBeTruthy();
    unmount();
    bff.routes[TEAMS] = ok(geenJeugdteams);
    const tweede = render(<App />);
    expect(await screen.findByText('Je bent van geen enkel Jeugdteam teamleider.')).toBeTruthy();
    tweede.unmount();
    bff.routes[TEAMS] = () => ({ status: 500 });
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
  });
});

describe('Wmo en Jeugd naast elkaar in de werkplek (V-J21)', () => {
  it.each([
    ['een consulent van de Wmo', consulent, ['/jeugd', '/jeugd/team']],
    ['een teamleider van de Wmo', teamleider, ['/jeugd', '/jeugd/team']],
    ['een jeugdconsulent', jeugdconsulent, ['/taken', '/team', '/besluiten', '/contactmoment', '/jeugd/team']],
    ['een jeugdteamleider', jeugdteamleider, ['/taken', '/team', '/vernietigingslijst', '/jeugd']],
  ])('%s: geen scherm van het andere domein, en de werkplek vraagt de API niets', async (_omschrijving, ik, paden) => {
    bff.ingelogd(ik);
    for (const pad of paden) {
      window.history.replaceState({}, '', pad);
      const { unmount } = render(<App />);
      expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeTruthy();
      unmount();
    }
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/'))).toEqual([]);
  });

  it('wie in beide werkt, begint bij de Wmo en wisselt in de kop; nooit beide lijsten samen', async () => {
    bff.ingelogd(consulentInTweeDomeinen);
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
    const { unmount } = render(<App />);
    expect(await screen.findByText('Vlietdorp · Werkplek Wmo')).toBeTruthy();
    expect(links()).toEqual([
      ['Mijn werkvoorraad', '/'],
      ['Mijn taken', '/taken'],
      ['Contactmoment vastleggen', '/contactmoment'],
    ]);
    expect(links('Domeinen')).toEqual([
      ['Wmo', '/'],
      ['Jeugd', '/jeugd'],
    ]);
    expect(bff.verzoeken.some((v) => v.pad.startsWith('/api/jeugd'))).toBe(false);
    unmount();
    bff.verzoeken.length = 0;

    open('/jeugd/aanvragen/JA-1');
    expect(await screen.findByText('Vlietdorp · Werkplek Jeugd')).toBeTruthy();
    expect(links()).toEqual([['Mijn werkvoorraad', '/jeugd']]);
    expect(screen.getByRole('link', { name: 'Jeugd' }).getAttribute('aria-current')).toBe('true');
    expect(screen.getByRole('link', { name: 'Wmo' }).hasAttribute('aria-current')).toBe(false);
    await screen.findByText(String(jeugdzaak.hulpvraag));
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).every((v) => v.pad.startsWith('/api/jeugd'))).toBe(
      true,
    );
  });
});
