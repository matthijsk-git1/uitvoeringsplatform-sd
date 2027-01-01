import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { teamleider } from './voorbeelden/ik';
import { mijnTeams } from './voorbeelden/mijn-teams';
import {
  legeTeamwerkvoorraad,
  metOpenTaak,
  teamwerkvoorraad,
  teamwerkvoorraadMetEenMelding,
} from './voorbeelden/teamwerkvoorraad';

// De teamwerkvoorraad van de teamleider (T1, ADR-0020): de meldingen van de eigen teams met termijn, status, team
// en aan wie ze zijn toegewezen, op naam uit `GET /api/mijn-teams` (ADR-0034, beslispunt C). Geen inhoud, geen link
// naar een melding en geen oppakken (T4). Volgorde, termijn en termijnstatus komen uit de API (R-001 t/m R-003).
// Toewijzen en herverdelen per regel (T2) staat in `TeamwerkvoorraadHerverdelen.test.tsx`.

const bff = gebruikNepBff();

const tabel = () => screen.findByRole('table', { name: /^Teamwerkvoorraad/ });
const rijen = async () =>
  within(await tabel())
    .getAllByRole('row')
    .slice(1);
const kolom = async (kop: string) => {
  const t = await tabel();
  const index = within(t)
    .getAllByRole('columnheader')
    .findIndex((k) => k.textContent === kop);
  expect(index).toBeGreaterThanOrEqual(0);
  return (await rijen()).map((r) => within(r).getAllByRole('cell')[index]?.lastChild?.textContent);
};
/** Het nummer en het team staan samen in de eerste cel. */
const eersteCel = async () => (await rijen()).map((r) => within(r).getAllByRole('cell')[0]);
const nummers = async () => (await eersteCel()).map((c) => c?.firstChild?.textContent);
const teams = async () => (await eersteCel()).map((c) => c?.lastChild?.textContent);

describe('teamwerkvoorraad (ingelogd als teamleider)', () => {
  it('per eigen team hoe het vandaag verdeelt; wijzigen kan alleen de beheerder (R-076)', async () => {
    render(<App />);
    expect(
      await screen.findByText(
        'Team Noord verdeelt nieuwe meldingen op aantal zaken. De consulent met de minste open meldingen krijgt een nieuwe melding.',
      ),
    ).toBeDefined();
    expect(
      screen.getByText(
        'Team Zuid verdeelt nieuwe meldingen niet automatisch. De teamleider wijst elke nieuwe melding toe.',
      ),
    ).toBeDefined();
  });

  beforeEach(() => {
    bff.ingelogd(teamleider);
    bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraad);
    bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
    window.history.replaceState({}, '', '/team');
  });

  it('een kop, de kolommen met de velden van de API, en een kolom voor de handeling', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Teamwerkvoorraad' })).toBeDefined();
    expect(
      within(await tabel())
        .getAllByRole('columnheader')
        .map((k) => k.textContent),
    ).toEqual(['Melding', 'Termijn', 'Einde termijn', 'Wacht op', 'Status', 'Toegewezen', 'Actie']);
  });

  it('AUD-065: op wie elke melding wacht, met een filter en het aantal per keuze (R-004)', async () => {
    render(<App />);

    expect(await kolom('Wacht op')).toEqual(['consulent', 'teamleider', 'teamleider', 'consulent']);
    const filter = within(screen.getByRole('combobox', { name: 'Wacht op' }));
    expect(filter.getAllByRole('option').map((o) => o.textContent)).toEqual([
      'Iedereen',
      'Consulent (2)',
      'Inwoner (0)',
      'Toetser (0)',
      'Besluitvormer (0)',
      'Teamleider (2)',
    ]);
    fireEvent.change(screen.getByRole('combobox', { name: 'Wacht op' }), { target: { value: 'teamleider' } });
    expect(await nummers()).toEqual(['2026-000004', '2026-000003']);
    expect(screen.getByRole('option', { name: 'Vandaag (1)' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Filters wissen' }));
    expect(await nummers()).toHaveLength(4);
  });

  it('de meldingen in de volgorde van de API, met termijn, uitleg, status en de naam van het team', async () => {
    render(<App />);

    expect(await nummers()).toEqual(['2026-000002', '2026-000004', '2026-000003', '2026-000001']);
    expect(await teams()).toEqual(['Team Noord', 'Team Zuid', 'Team Noord', 'Team Noord']);
    expect(await kolom('Status')).toEqual(['in behandeling', 'nieuw', 'nieuw', 'in behandeling']);

    fireEvent.click(screen.getByRole('button', { name: 'Toon uitleg bij de termijnen' }));
    const m3 = within((await rijen())[2] as HTMLElement);
    expect(m3.getByText('12 oktober 2026')).toBeDefined();
    expect(m3.getByText('23 november 2026')).toBeDefined();
    expect(m3.getByText('let op, nog 7 dagen')).toBeDefined();
    expect(m3.getByText(/^Gemeld op/)).toBeDefined();
    expect(m3.getByText(/zes weken na de melding van 12 oktober 2026 \(Wmo 2015, art\. 2\.3\.2\)/)).toBeDefined();
  });

  it('elke termijnstatus in woorden, met de dagen erbij (R-002)', async () => {
    render(<App />);

    const termijnen = await kolom('Termijn');
    expect(termijnen).toHaveLength(4);
    ['verstreken, 7 dagen geleden', 'vandaag', 'let op, nog 7 dagen', 'ruim, nog 28 dagen'].forEach((t, i) =>
      expect(termijnen[i]).toContain(t),
    );
  });

  it('aan wie: de naam uit de eigen teams (beslispunt C), en nooit het interne ID van de consulent', async () => {
    render(<App />);

    // C-22 heeft het team verlaten: geen naam in de eigen teams, maar de melding blijft bij hem (R-010).
    expect(await kolom('Toegewezen')).toEqual([
      'Fatima Synthetisch',
      'niet toegewezen',
      'niet toegewezen',
      'toegewezen, niet aan een consulent van jouw teams',
    ]);
    expect(screen.queryByText(/C-15|C-22/)).toBeNull();
  });

  it('een consulent zonder naam in de tabel medewerker: dat staat er, zonder het ID', async () => {
    const zonderNaam = structuredClone(teamwerkvoorraad);
    (zonderNaam.meldingen[0] as { toegewezenAan: string | null }).toegewezenAan = 'C-23';
    bff.routes['GET /api/teamwerkvoorraad'] = ok(zonderNaam);
    render(<App />);

    expect((await kolom('Toegewezen'))[0]).toBe('toegewezen, naam onbekend');
    expect(screen.queryByText(/C-23/)).toBeNull();
  });

  it('de teamleider opent hier geen melding en pakt niets op (T4): geen links, alleen toewijzen of herverdelen', async () => {
    render(<App />);

    const t = within(await tabel());
    expect(t.queryAllByRole('link')).toHaveLength(0);
    expect(t.getAllByRole('button').map((k) => k.getAttribute('aria-label'))).toEqual([
      'Herverdelen melding 2026-000002',
      'Toewijzen melding 2026-000004',
      'Toewijzen melding 2026-000003',
      'Herverdelen melding 2026-000001',
    ]);
  });

  it('kunnen de eigen teams niet worden opgehaald: de lijst wel, zonder namen en zonder toewijzen of herverdelen', async () => {
    bff.routes['GET /api/mijn-teams'] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'De consulenten van jouw teams konden niet worden opgehaald. De lijst staat er, maar toewijzen en ' +
        'herverdelen kan nu niet. Vernieuw de pagina om het opnieuw te proberen.',
    );
    expect(await kolom('Toegewezen')).toEqual(['toegewezen', 'niet toegewezen', 'niet toegewezen', 'toegewezen']);
    expect(await teams()).toEqual(['noord', 'zuid', 'noord', 'noord']);
    expect(within(await tabel()).queryAllByRole('button')).toHaveLength(0);
  });

  it('afgerond met een open taak heeft geen lopende termijn, ook in het formulier', async () => {
    bff.routes['GET /api/teamwerkvoorraad'] = ok(metOpenTaak);
    render(<App />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Termijn' }), { target: { value: 'afgerond' } });
    expect(await nummers()).toEqual(['2026-000010']);
    expect(await kolom('Einde termijn')).toEqual(['Geen termijn']);
    fireEvent.click(await screen.findByRole('button', { name: 'Herverdelen melding 2026-000010' }));
    expect(screen.getByText(/De melding blijft afgerond/)).toBeDefined();
  });

  it('gesloten met een open taak ook (R-092 van wmo-aanvraag)', async () => {
    const meldingen = metOpenTaak.meldingen.map((m) => (m.status === 'afgerond' ? { ...m, status: 'gesloten' } : m));
    bff.routes['GET /api/teamwerkvoorraad'] = ok({ ...metOpenTaak, meldingen });
    render(<App />);
    fireEvent.change(await screen.findByRole('combobox', { name: 'Termijn' }), { target: { value: 'afgerond' } });
    expect(await nummers()).toEqual(['2026-000010']);
    expect(screen.getByRole('heading', { level: 2, name: /Afgerond of gesloten met open taak/ })).toBeDefined();
    fireEvent.click(await screen.findByRole('button', { name: 'Herverdelen melding 2026-000010' }));
    expect(screen.getByText(/De melding blijft gesloten/)).toBeDefined();
  });
  it('noemt de peildatum', async () => {
    render(<App />);

    expect(await screen.findByText('Peildatum 16 november 2026.')).toBeDefined();
  });

  it('twee verzoeken naar de API: de teamwerkvoorraad en de eigen teams, elk één keer', async () => {
    render(<App />);

    await screen.findByRole('button', { name: 'Herverdelen melding 2026-000002' });
    expect(
      bff.verzoeken
        .filter((v) => v.pad.startsWith('/api/'))
        .map((v) => v.pad)
        .sort(),
    ).toEqual(['/api/mijn-teams', '/api/teamwerkvoorraad']);
  });

  it('de doelbalk: termijnen bewaken zonder de inhoud, en de namen en elke toewijzing met het doel werk verdelen', async () => {
    render(<App />);

    await screen.findByText('Doel: termijnen bewaken.');
    expect(screen.getByText(/^Je ziet van de meldingen van jouw teams/).textContent).toBe(
      'Je ziet van de meldingen van jouw teams de termijn, de status en aan wie ze zijn ' +
        'toegewezen, niet de inhoud (Wmo 2015, art. 2.3.2 lid 1 en art. 2.3.5 lid 2). ' +
        'Deze raadpleging komt met dit doel in de audittrail. De namen van de consulenten van jouw teams komen er ' +
        'per team in met het doel werk verdelen, en elke toewijzing, herverdeling en overdracht aan een ander team ook.',
    );
  });

  it('geen meldingen bij jouw teams: dat staat er, zonder tabel', async () => {
    bff.routes['GET /api/teamwerkvoorraad'] = ok(legeTeamwerkvoorraad);
    render(<App />);

    expect(await screen.findByText('Er liggen geen meldingen bij jouw teams.')).toBeDefined();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('lukt het ophalen niet: een foutmelding', async () => {
    bff.routes['GET /api/teamwerkvoorraad'] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De teamwerkvoorraad kon niet worden opgehaald');
    expect(screen.queryByRole('table')).toBeNull();
  });
});

describe('peildatum in de URL van de teamwerkvoorraad', () => {
  beforeEach(() => {
    bff.ingelogd(teamleider);
    bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraadMetEenMelding);
    bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
  });

  it('een geldige peildatum gaat mee naar de API', async () => {
    window.history.replaceState({}, '', '/team?peildatum=2026-11-16');
    render(<App />);

    await tabel();
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/teamwerkvoorraad'))?.pad).toBe(
      '/api/teamwerkvoorraad?peildatum=2026-11-16',
    );
  });

  it('een ongeldige peildatum wordt genegeerd', async () => {
    window.history.replaceState({}, '', '/team?peildatum=morgen');
    render(<App />);

    await tabel();
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/teamwerkvoorraad'))?.pad).toBe('/api/teamwerkvoorraad');
  });
});

it('bladert door 312 meldingen en combineert zoeken en drie filters zonder extra raadpleging', async () => {
  bff.ingelogd(teamleider);
  window.history.replaceState({}, '', '/team');
  bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
  bff.routes['GET /api/teamwerkvoorraad'] = ok({
    ...teamwerkvoorraad,
    meldingen: [
      ...Array.from({ length: 308 }, (_, i) => ({
        ...teamwerkvoorraad.meldingen[0],
        id: 'T-' + i,
        zaaknummer: '2025-' + String(i).padStart(6, '0'),
      })),
      ...teamwerkvoorraad.meldingen,
    ],
  });
  render(<App />);
  expect(await rijen()).toHaveLength(15);
  fireEvent.click(screen.getByRole('button', { name: 'Volgende' }));
  expect((await nummers())[0]).toBe('2025-000015');
  const kies = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
  kies('Team', 'zuid');
  kies('Termijn', 'vandaag');
  kies('Consulent', 'niemand');
  expect(await nummers()).toEqual(['2026-000004']);
  expect(screen.getByRole('option', { name: 'Team Zuid (1)' })).toBeDefined();
  expect(screen.getByRole('option', { name: 'Vandaag (1)' })).toBeDefined();
  expect(screen.getByRole('option', { name: 'Fatima Synthetisch (0)' })).toBeDefined();
  kies('Consulent', 'C-15');
  expect(screen.getByText(/Geen meldingen met deze filters/)).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Filters wissen' }));
  expect((await nummers())[0]).toBe('2025-000000');
  expect(document.activeElement).toBe(screen.getByRole('searchbox', { name: 'Zoek op zaaknummer' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '2025-307' } });
  expect(await nummers()).toEqual(['2025-000307']);
  expect(screen.getByText(/^1 van 312 meldingen/)).toBeDefined();
  expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/'))).toHaveLength(2);
});
