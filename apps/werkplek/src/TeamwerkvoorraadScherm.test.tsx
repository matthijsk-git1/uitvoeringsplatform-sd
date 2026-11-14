import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { teamleider } from './voorbeelden/ik';
import { legeTeamwerkvoorraad, teamwerkvoorraad, teamwerkvoorraadMetEenMelding } from './voorbeelden/teamwerkvoorraad';

// De teamwerkvoorraad van de teamleider (T1, ADR-0020): de meldingen van de eigen teams met termijn, status, team
// en of ze zijn toegewezen. Geen inhoud, geen link naar een melding en geen oppakken (T4). Volgorde, termijn en
// termijnstatus komen uit de API (R-001 t/m R-003).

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
  return (await rijen()).map((r) => within(r).getAllByRole('cell')[index]?.textContent);
};

describe('teamwerkvoorraad (ingelogd als teamleider)', () => {
  beforeEach(() => {
    bff.ingelogd(teamleider);
    bff.routes['GET /api/teamwerkvoorraad'] = ok(teamwerkvoorraad);
    window.history.replaceState({}, '', '/team');
  });

  it('een kop, en de kolommen met de negen velden van de API', async () => {
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Teamwerkvoorraad' })).toBeDefined();
    expect(
      within(await tabel())
        .getAllByRole('columnheader')
        .map((k) => k.textContent),
    ).toEqual(['Melding', 'Meldingsdatum', 'Einde onderzoek', 'Termijn', 'Status', 'Team', 'Toegewezen']);
  });

  it('de meldingen in de volgorde van de API, met termijn, uitleg, status en team', async () => {
    render(<App />);

    expect(await kolom('Melding')).toEqual(['M-2', 'M-4', 'M-3', 'M-1']);
    expect(await kolom('Team')).toEqual(['noord', 'zuid', 'noord', 'noord']);
    expect(await kolom('Status')).toEqual(['in behandeling', 'nieuw', 'nieuw', 'in behandeling']);

    const m3 = within((await rijen())[2] as HTMLElement);
    expect(m3.getByText('12 oktober 2026')).toBeDefined();
    expect(m3.getByText('23 november 2026')).toBeDefined();
    expect(m3.getByText('let op, nog 7 dagen')).toBeDefined();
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

  it('toegewezen of niet, zonder het interne ID van de consulent', async () => {
    render(<App />);

    expect(await kolom('Toegewezen')).toEqual(['toegewezen', 'niet toegewezen', 'niet toegewezen', 'toegewezen']);
    expect(screen.queryByText(/C-15|C-22/)).toBeNull();
  });

  it('de teamleider opent hier geen melding en pakt niets op (T4): geen links en geen knoppen in de tabel', async () => {
    render(<App />);

    const t = within(await tabel());
    expect(t.queryAllByRole('link')).toHaveLength(0);
    expect(t.queryAllByRole('button')).toHaveLength(0);
  });

  it('noemt de peildatum', async () => {
    render(<App />);

    expect(await screen.findByText('Peildatum 16 november 2026.')).toBeDefined();
  });

  it('precies één verzoek naar de API', async () => {
    render(<App />);

    await tabel();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/teamwerkvoorraad']);
  });

  it('de doelbalk: het doel termijnen bewaken, zonder de inhoud, en dat de raadpleging in de audittrail komt', async () => {
    render(<App />);

    const balk = await screen.findByText(/^Doel: termijnen bewaken\./);
    expect(balk.closest('p')?.textContent).toBe(
      'Doel: termijnen bewaken. Je ziet van de meldingen van jouw teams de termijn, de status en of ze zijn ' +
        'toegewezen, niet de inhoud (Wmo 2015, art. 2.3.2 lid 1 en art. 2.3.5 lid 2). ' +
        'Deze raadpleging komt met dit doel in de audittrail.',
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
