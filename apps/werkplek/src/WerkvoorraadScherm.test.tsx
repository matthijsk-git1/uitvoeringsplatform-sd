import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import {
  legeWerkvoorraad,
  werkvoorraad,
  werkvoorraadMetAlleTermijnstatussen,
  werkvoorraadMetBeslistermijn,
  werkvoorraadMetEenMelding,
  werkvoorraadZonderEinddatum,
} from './voorbeelden/werkvoorraad';

const bff = gebruikNepBff();

describe('werkvoorraad (ingelogd als consulent)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
  });

  it('toont de meldingen in de volgorde van de API, met termijn, uitleg en status', async () => {
    render(<App />);

    const tabel = await screen.findByRole('table', { name: /Werkvoorraad/ });
    const rijen = within(tabel).getAllByRole('row').slice(1);
    expect(rijen.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual(['M-3', 'M-1']);

    const m3 = within(rijen[0] as HTMLElement);
    expect(m3.getByText('12 oktober 2026')).toBeDefined();
    expect(m3.getByText('23 november 2026')).toBeDefined();
    expect(m3.getByText('let op, nog 7 dagen')).toBeDefined();
    expect(m3.getByText(/zes weken na de melding van 12 oktober 2026 \(Wmo 2015, art\. 2\.3\.2\)/)).toBeDefined();
    expect(m3.getByText('nieuw')).toBeDefined();
  });

  it('noemt de peildatum (de gemeente staat in de kop)', async () => {
    render(<App />);

    expect(await screen.findByText('Peildatum 16 november 2026.')).toBeDefined();
  });

  it('alleen een nieuwe melding heeft de knop oppakken', async () => {
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Oppakken melding M-3' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-1' })).toBeNull();
  });

  it('oppakken: POST met de CSRF-header, daarna de werkvoorraad opnieuw en een bevestiging', async () => {
    let opgepakt = false;
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => {
      opgepakt = true;
      return { status: 200, lichaam: { id: 'M-3', status: 'in behandeling' } };
    };
    const voor = bff.routes['GET /api/werkvoorraad'];
    bff.routes['GET /api/werkvoorraad'] = (init) => {
      const antwoord = voor?.(init) ?? { status: 500 };
      if (!opgepakt) return antwoord;
      const lichaam = antwoord.lichaam as { meldingen: { id: string; status: string }[] };
      return {
        status: 200,
        lichaam: {
          ...lichaam,
          meldingen: lichaam.meldingen.map((m) => (m.id === 'M-3' ? { ...m, status: 'in behandeling' } : m)),
        },
      };
    };
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 is opgepakt');
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/meldingen/M-3/oppakken');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-3' })).toBeNull();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/werkvoorraad'))).toHaveLength(2);
  });

  it('oppakken van een melding die niet meer kan: een melding, geen fout', async () => {
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({
      status: 409,
      lichaam: { message: 'De melding is afgerond en kan niet meer worden opgepakt.' },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 kan niet meer worden opgepakt');
  });

  it('elke termijnstatus in woorden, met de dagen erbij (R-002)', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetAlleTermijnstatussen);
    render(<App />);

    const tabel = await screen.findByRole('table', { name: /Werkvoorraad/ });
    const rijen = within(tabel).getAllByRole('row').slice(1);
    const termijnen = [
      'verstreken, 7 dagen geleden',
      'vandaag',
      'let op, nog 7 dagen',
      'ruim, nog 28 dagen',
      'onderzoek uitgevoerd',
    ];
    expect(rijen).toHaveLength(termijnen.length);
    rijen.forEach((rij, i) => expect(within(rij).getByText(termijnen[i] ?? '')).toBeDefined());
  });

  it('een melding zonder einddatum: geen badge, wel de uitleg', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadZonderEinddatum);
    render(<App />);

    const rij = within(
      (await screen.findByText(/feestdagentabel dekt 2028 niet volledig/)).closest('tr') as HTMLElement,
    );
    expect(rij.getByText('onbekend')).toBeDefined();
    expect(rij.queryByText(/^(ruim|let op|vandaag|verstreken)/)).toBeNull();
  });

  it('een lege werkvoorraad: dat staat er', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(legeWerkvoorraad);
    render(<App />);

    expect(await screen.findByText('Er zijn geen meldingen aan jou toegewezen.')).toBeDefined();
  });

  it('lukt het ophalen niet: een foutmelding', async () => {
    bff.routes['GET /api/werkvoorraad'] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De werkvoorraad kon niet worden opgehaald');
  });
});

describe('de lopende termijn (R-027)', () => {
  it('met een aanvraag noemt de badge de beslistermijn en staat haar einde in de kolom Einde termijn', async () => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetBeslistermijn);
    render(<App />);

    const tabel = await screen.findByRole('table', { name: /Werkvoorraad/ });
    expect(within(tabel).getAllByRole('columnheader')[2]?.textContent).toBe('Einde termijn');
    const [m6, m1] = within(tabel).getAllByRole('row').slice(1) as [HTMLElement, HTMLElement];
    expect(within(m6).getByText('1 december 2026')).toBeDefined();
    expect(within(m6).getByText('beslistermijn: ruim, nog 8 dagen')).toBeDefined();
    expect(within(m6).getByText(/^De gemeente beslist uiterlijk op 1 december 2026/)).toBeDefined();
    expect(within(m1).getByText('ruim, nog 21 dagen')).toBeDefined();
  });
});

describe('peildatum in de URL', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetEenMelding);
  });

  it('een geldige peildatum gaat mee naar de API en naar de links', async () => {
    window.history.replaceState({}, '', '/?peildatum=2026-11-16');
    render(<App />);

    expect((await screen.findByRole('link', { name: 'M-3' })).getAttribute('href')).toBe(
      '/meldingen/M-3?peildatum=2026-11-16',
    );
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/werkvoorraad'))?.pad).toBe(
      '/api/werkvoorraad?peildatum=2026-11-16',
    );
  });

  it('een ongeldige peildatum wordt genegeerd', async () => {
    window.history.replaceState({}, '', '/?peildatum=morgen');
    render(<App />);

    expect((await screen.findByRole('link', { name: 'M-3' })).getAttribute('href')).toBe('/meldingen/M-3');
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/werkvoorraad'))?.pad).toBe('/api/werkvoorraad');
  });
});
