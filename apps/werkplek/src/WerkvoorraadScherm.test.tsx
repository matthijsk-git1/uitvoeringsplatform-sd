import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { afgerond, nietsAfgerond, veelAfgerond } from './voorbeelden/afgerond';
import { consulent, consulentEnTeamleider } from './voorbeelden/ik';
import { meldingZonderHulpvraag } from './voorbeelden/melding';
import { takenNietVerzonden } from './voorbeelden/taken';
import {
  groteWerkvoorraad,
  legeWerkvoorraad,
  werkvoorraad,
  werkvoorraadMetAlleTermijnstatussen,
  werkvoorraadMetBeslistermijn,
  werkvoorraadMetEenMelding,
  werkvoorraadWachtOp,
  werkvoorraadZonderEinddatum,
} from './voorbeelden/werkvoorraad';

const bff = gebruikNepBff();

describe('werkvoorraad (ingelogd als consulent)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
  });

  it('toont de meldingen in de volgorde van de API, met termijn en status', async () => {
    render(<App />);

    const tabel = await screen.findByRole('table', { name: /Werkvoorraad/ });
    const rijen = within(tabel).getAllByRole('row').slice(1);
    expect(rijen.map((r) => within(r).getAllByRole('cell')[0]?.textContent)).toEqual(['2026-000003', '2026-000001']);

    const m3 = within(rijen[0] as HTMLElement);
    expect(m3.getByText('23 november 2026')).toBeDefined();
    expect(m3.getByText('let op, nog 7 dagen')).toBeDefined();
    expect(m3.getByText('nieuw')).toBeDefined();
  });

  it('toont de uitleg bij alle termijnen met één klik, en verbergt haar weer', async () => {
    render(<App />);
    const uitleg = /zes weken na de melding van 12 oktober 2026 \(Wmo 2015, art\. 2\.3\.2\)/;
    const knop = await screen.findByRole('button', { name: 'Toon uitleg bij de termijnen' });
    expect(screen.queryByText(uitleg)).toBeNull();
    fireEvent.click(knop);
    const rijen = within(screen.getByRole('table')).getAllByRole('row').slice(1);
    rijen.forEach((rij) => expect(within(rij).getByText(/^Gemeld op/)).toBeDefined());
    expect(screen.getByText(uitleg)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Verberg uitleg bij de termijnen' }));
    expect(screen.queryByText(uitleg)).toBeNull();
  });

  it('noemt de peildatum (de gemeente staat in de kop)', async () => {
    render(<App />);

    expect(await screen.findByText('Peildatum 16 november 2026.')).toBeDefined();
  });

  it.each([consulent, consulentEnTeamleider])(
    'selecteert in $gemeente op de ontvangen termijnstatus, zonder nieuw verzoek of andere volgorde',
    async (ik) => {
      bff.ingelogd(ik);
      bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetAlleTermijnstatussen);
      render(<App />);

      const groep = within(await screen.findByRole('group', { name: 'Termijn' }));
      const aantal = bff.verzoeken.length;
      const nummers = () =>
        within(screen.getByRole('table'))
          .getAllByRole('link')
          .map((link) => link.textContent);
      expect(groep.getByRole('radio', { name: /^Alle/, checked: true })).toBeDefined();
      const alle = ['2026-000002', '2026-000004', '2026-000003', '2026-000001', '2026-000008'];
      expect(nummers()).toEqual(alle);
      // M-8 heeft dezelfde einddatum als M-2, maar het onderzoek is al uitgevoerd.
      fireEvent.click(groep.getByRole('radio', { name: /^Verstreken/ }));
      expect(nummers()).toEqual(['2026-000002']);
      fireEvent.click(groep.getByRole('radio', { name: /^Vandaag/ }));
      expect(nummers()).toEqual(['2026-000004']);
      fireEvent.click(groep.getByRole('radio', { name: /^Let op/ }));
      expect(nummers()).toEqual(['2026-000003']);
      expect(screen.getByRole('status').textContent).toContain('Let op');
      fireEvent.click(groep.getByRole('radio', { name: /^Alle/ }));
      expect(nummers()).toEqual(alle);
      expect(bff.verzoeken).toHaveLength(aantal);
    },
  );

  it('onderscheidt een lege selectie van een lege werkvoorraad en laat de keuze beschikbaar', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('radio', { name: /^Vandaag/ }));

    expect(screen.getByText('Geen meldingen met deze termijnstatus.')).toBeDefined();
    expect(screen.queryByText(/geen open meldingen aan jou toegewezen/i)).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^Alle/ }));
    expect(within(screen.getByRole('table')).getAllByRole('link')).toHaveLength(2);
  });

  it('alleen een nieuwe melding heeft de knop oppakken', async () => {
    render(<App />);

    expect(await screen.findByRole('button', { name: 'Oppakken melding 2026-000003' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding 2026-000001' })).toBeNull();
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

    fireEvent.click(await screen.findByRole('radio', { name: /^Let op/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '2026 3' } });
    const knop = screen.getByRole('button', { name: 'Oppakken melding 2026-000003' });
    knop.focus();
    fireEvent.click(knop);

    await screen.findByText(/Melding 2026-000003 is opgepakt/);
    expect(screen.getByDisplayValue('2026 3')).toBeDefined();
    expect(screen.getByRole('radio', { name: /^Let op/, checked: true })).toBeDefined();
    expect(screen.queryByRole('link', { name: '2026-000001' })).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: '2026-000003' })));
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.pad).toBe('/api/meldingen/M-3/oppakken');
    expect(post?.headers.get('x-werkplek')).toBe('1');
    expect(screen.queryByRole('button', { name: 'Oppakken melding 2026-000003' })).toBeNull();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/werkvoorraad'))).toHaveLength(2);
  });

  it('verwijdert een vervallen toewijzing en geeft de focus terug na het verdwijnen van de rij', async () => {
    render(<App />);
    const knop = await screen.findByRole('button', { name: 'Oppakken melding 2026-000003' });
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({ status: 404 });
    bff.routes['GET /api/werkvoorraad'] = ok(legeWerkvoorraad);
    knop.focus();
    fireEvent.click(knop);

    await screen.findByText('Er zijn geen open meldingen aan jou toegewezen.');
    expect(screen.queryByRole('link', { name: '2026-000003' })).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('niet (meer) aan jou toegewezen');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')));
  });

  it.each([403, 500])('laat na mislukt herladen (%i) geen oude lijst, peildatum of acties staan', async (status) => {
    render(<App />);
    const knop = await screen.findByRole('button', { name: 'Oppakken melding 2026-000003' });
    bff.routes['POST /api/meldingen/M-3/oppakken'] = ok({ id: 'M-3', status: 'in behandeling' });
    bff.routes['GET /api/werkvoorraad'] = () => ({ status });
    fireEvent.click(knop);

    expect((await screen.findByRole('alert')).textContent).toContain('De werkvoorraad kon niet worden opgehaald');
    expect(screen.getByRole('status').textContent).toContain('Melding 2026-000003 is opgepakt');
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.queryByText(/Peildatum/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });

  it('oppakken van een melding die niet meer kan: een melding, geen fout', async () => {
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({
      status: 409,
      lichaam: { message: 'De melding is afgerond en kan niet meer worden opgepakt.' },
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'Oppakken melding 2026-000003' }));

    await screen.findByText(/Melding 2026-000003 kan niet meer worden opgepakt/);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('start geen tweede actie tijdens oppakken en herladen en laat verplaatste focus met rust', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetAlleTermijnstatussen);
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({ status: 503 });
    render(<App />);
    const knop = await screen.findByRole('button', { name: 'Oppakken melding 2026-000003' });
    const andere = screen.getByRole('button', { name: 'Oppakken melding 2026-000004' });
    const link = screen.getByRole('link', { name: '2026-000004' });
    knop.focus();
    fireEvent.click(knop);
    fireEvent.click(knop);
    fireEvent.click(andere);
    link.focus();

    await screen.findByText(/Oppakken van melding 2026-000003 is niet gelukt/);
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(1);
    expect(document.activeElement).toBe(link);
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
    fireEvent.click(screen.getByRole('radio', { name: /^Let op/ }));
    expect(screen.queryByRole('link', { name: '2026-000009' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^Alle/ }));
    expect(screen.getByRole('link', { name: '2026-000009' })).toBeDefined();
  });

  it('bij een lege werkvoorraad blijft een retourtaak bereikbaar, pas bij het openen van Mijn taken', async () => {
    window.history.replaceState({}, '', '/?peildatum=2026-11-27');
    bff.routes['GET /api/werkvoorraad'] = ok({ ...legeWerkvoorraad, peildatum: '2026-11-27' });
    bff.routes['GET /api/taken'] = ok(takenNietVerzonden);
    const lijst = render(<App />);

    expect(await screen.findByText('Er zijn geen open meldingen aan jou toegewezen.')).toBeDefined();
    const adres = screen.getByRole('link', { name: 'Bekijk mijn taken' }).getAttribute('href');
    expect(adres).toBe('/taken?peildatum=2026-11-27');
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
      '/api/werkvoorraad?peildatum=2026-11-27',
    ]);
    expect(screen.queryByRole('radio')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();

    lijst.unmount();
    window.history.replaceState({}, '', adres);
    render(<App />);
    expect(await screen.findByRole('button', { name: /^Taak afhandelen bij melding 2026-000004/ })).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.pad === '/api/taken')).toHaveLength(1);
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it('lukt het ophalen niet: een foutmelding', async () => {
    bff.routes['GET /api/werkvoorraad'] = () => ({ status: 500 });
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De werkvoorraad kon niet worden opgehaald');
  });
});

describe('zoeken op zaaknummer en de eerdere termijnkeuze hervatten', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetAlleTermijnstatussen);
  });

  it('zoekt alleen in de nummers binnen de selectie, zonder de zoektekst te versturen of bewaren', async () => {
    render(<App />);
    const veld = await screen.findByRole('searchbox', { name: 'Zoek op zaaknummer' });
    expect(veld.getAttribute('autocomplete')).toBe('off');
    expect(veld.getAttribute('spellcheck')).toBe('false');
    const aantal = bff.verzoeken.length;
    fireEvent.click(screen.getByRole('radio', { name: /^Vandaag/ }));
    fireEvent.change(veld, { target: { value: ' 2026 4 ' } });
    expect(within(screen.getByRole('table')).getByRole('link', { name: '2026-000004' })).toBeDefined();
    fireEvent.change(veld, { target: { value: 'onderzoek' } });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Geen meldingen gevonden');
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Zoek in alle meldingen' })).toBeNull();
    expect(window.location.href).not.toContain('onderzoek');
    expect(JSON.stringify(window.history.state)).not.toContain('onderzoek');
    expect(window.localStorage.length).toBe(0);
    expect(window.sessionStorage.length).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Alles wissen' }));
    expect(screen.getByRole('radio', { name: /^Alle/, checked: true })).toBeDefined();
    expect(veld).toBe(document.activeElement);
    expect(screen.getByDisplayValue('')).toBe(veld);
    expect(window.location.hash).toBe('');
    expect(within(screen.getByRole('table')).getAllByRole('link')).toHaveLength(5);
    expect(bff.verzoeken).toHaveLength(aantal);
  });

  it('verbreedt alleen op verzoek en keert met één handeling terug naar Vandaag', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(groteWerkvoorraad);
    render(<App />);
    const veld = await screen.findByRole('searchbox');
    const aantal = bff.verzoeken.length;
    fireEvent.click(screen.getByRole('radio', { name: /^Vandaag/ }));
    fireEvent.change(veld, { target: { value: '2026-000550' } });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByText('Dit nummer staat niet in de huidige selectie.')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
    expect(screen.getByRole('radio', { name: /^Alle/, checked: true })).toBeDefined();
    expect(screen.getByDisplayValue('2026-000550')).toBe(document.activeElement);
    expect(within(screen.getByRole('table')).getByRole('link').textContent).toBe('2026-000550');
    fireEvent.click(screen.getByRole('button', { name: 'Terug naar Vandaag' }));
    expect(screen.getByRole('radio', { name: /^Vandaag/, checked: true })).toBeDefined();
    expect(within(screen.getByRole('table')).getByRole('link').textContent).toBe('2026-000004');
    expect(screen.getByDisplayValue('')).toBe(veld);
    expect(document.activeElement).toBe(veld);
    expect(bff.verzoeken).toHaveLength(aantal);
  });

  it('houdt de volgorde van de API bij een deel van het nummer en bij het leegmaken van het zoekveld', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(groteWerkvoorraad);
    render(<App />);
    const veld = await screen.findByRole('searchbox');
    fireEvent.change(veld, { target: { value: '2026-10' } });
    const nummers = () =>
      within(screen.getByRole('table'))
        .getAllByRole('link')
        .map((link) => link.textContent);
    expect(nummers()).toEqual([
      '2026-000101',
      '2026-000102',
      '2026-000103',
      '2026-000104',
      '2026-000105',
      '2026-000106',
      '2026-000107',
      '2026-000108',
      '2026-000109',
    ]);
    fireEvent.change(veld, { target: { value: '' } });
    expect(nummers()).toEqual(groteWerkvoorraad.meldingen.slice(0, 15).map((m) => m.zaaknummer));
    expect(screen.queryByRole('button', { name: 'Alles wissen' })).toBeNull();
  });

  it('haalt bij terugkeer uit de zaak met de dubbelrol de actuele selectie op, zonder oude zoektekst', async () => {
    bff.ingelogd(consulentEnTeamleider);
    bff.routes['GET /api/werkvoorraad'] = ok(groteWerkvoorraad);
    bff.routes['GET /api/meldingen/M-550'] = ok({ ...meldingZonderHulpvraag, id: 'M-550' });
    window.history.replaceState({}, '', '/?peildatum=2026-11-16');
    const lijst = render(<App />);
    fireEvent.click(await screen.findByRole('radio', { name: /^Vandaag/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '550' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
    const adres = screen.getByRole('link', { name: '2026-000550' }).getAttribute('href');
    expect(adres).toBe('/meldingen/M-550?peildatum=2026-11-16#werkvoorraad-vandaag');
    const vorigAdres = window.location.href;
    lijst.unmount();
    window.history.replaceState({}, '', adres);
    const zaak = render(<App />);
    await screen.findByRole('region', { name: 'Termijnen' });
    const terug = screen.getByRole('link', { name: 'Terug naar Vandaag' }).getAttribute('href');
    expect(terug).toBe('/?peildatum=2026-11-16#werkvoorraad-vandaag');
    expect(new URL(terug ?? '', window.location.href).href).toBe(vorigAdres);
    zaak.unmount();
    // Inmiddels zijn M-4 en M-550 niet meer toegewezen. Andere meldingen zijn er wel.
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
    window.history.replaceState({}, '', terug);
    render(<App />);
    await screen.findByText('Geen meldingen met deze termijnstatus.');
    expect(screen.getByRole('radio', { name: /^Vandaag/, checked: true })).toBeDefined();
    await waitFor(() => expect(screen.getByDisplayValue('')).toBe(document.activeElement));
    fireEvent.click(screen.getByRole('button', { name: 'Alles wissen' }));
    expect(screen.queryByRole('link', { name: '2026-000550' })).toBeNull();
    expect(screen.queryByRole('link', { name: '2026-000004' })).toBeNull();
    expect(bff.verzoeken.map((v) => v.pad)).toEqual([
      '/auth/ik',
      '/api/werkvoorraad?peildatum=2026-11-16',
      '/auth/ik',
      '/api/meldingen/M-550?peildatum=2026-11-16',
      '/auth/ik',
      '/api/werkvoorraad?peildatum=2026-11-16',
    ]);
  });

  it('een nieuwe termijnkeuze vervangt de eerdere selectie en laat de zoektekst staan', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('radio', { name: /^Verstreken/ }));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '2026-3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
    fireEvent.click(screen.getByRole('radio', { name: /^Let op/ }));
    expect(screen.getByDisplayValue('2026-3')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Terug naar Verstreken' })).toBeNull();
    expect(screen.getByRole('link', { name: '2026-000003' }).getAttribute('href')).toBe(
      '/meldingen/M-3#werkvoorraad-let-op',
    );
  });
});

describe('aantallen en bladeren (AUD-059, AUD-063)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(groteWerkvoorraad);
  });
  const termijn = (naam: RegExp) => screen.getByRole('radio', { name: naam }).closest('label')?.textContent;

  it('telt per keuze wat je overhoudt, en rekent zoeken en de andere filters mee', async () => {
    render(<App />);
    expect(await screen.findByText(/^64 meldingen, eerst wat het eerst af moet/)).toBeDefined();
    const aantal = bff.verzoeken.length;
    const alle = () => [/^Alle/, /^Verstreken/, /^Vandaag/, /^Let op/].map(termijn);
    expect(alle()).toEqual([' Alle 64', ' Verstreken 1', ' Vandaag 1', ' Let op 10']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '2026-10' } });
    expect(alle()).toEqual([' Alle 9', ' Verstreken 0', ' Vandaag 0', ' Let op 9']);
    expect(screen.getByText(/^9 van 64 meldingen/)).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Meer filters' }));
    expect(screen.getByRole('option', { name: 'Nieuw (9)' })).toBeDefined();
    expect(screen.getByRole('option', { name: 'In behandeling (0)' })).toBeDefined();
    expect(bff.verzoeken).toHaveLength(aantal);
  });

  it('bladert per vijftien, met de focus op de lijst, en begint na een andere keuze vooraan', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Volgende' }));
    expect(screen.getByText('16 tot en met 30 van 64')).toBeDefined();
    expect(within(screen.getByRole('table')).getAllByRole('link')[0]?.textContent).toBe('2026-000503');
    await waitFor(() => expect(document.activeElement?.id).toBe('lijst'));
    fireEvent.click(screen.getByRole('radio', { name: /^Let op/ }));
    expect(screen.queryByRole('button', { name: 'Volgende' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^Alle/ }));
    expect(screen.getByText('1 tot en met 15 van 64')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Vorige' }));
    expect(screen.getByText('1 tot en met 15 van 64')).toBeDefined();
  });

  it('noemt een filter dat achter Meer filters actief is', async () => {
    window.history.replaceState({}, '', '/#werkvoorraad-nieuw');
    render(<App />);
    expect((await screen.findByRole('button', { name: /^Meer filters/ })).textContent).toBe('Meer filters (1)');
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeDefined();
  });
});

describe('de lopende termijn (R-027)', () => {
  it('met een aanvraag noemt de badge de beslistermijn en staat haar einde in de kolom Einde termijn', async () => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetBeslistermijn);
    render(<App />);

    const tabel = await screen.findByRole('table', { name: /Werkvoorraad/ });
    expect(within(tabel).getAllByRole('columnheader')[2]?.textContent).toBe('Einde termijn');
    fireEvent.click(screen.getByRole('button', { name: 'Toon uitleg bij de termijnen' }));
    const [m6, m1] = within(tabel).getAllByRole('row').slice(1) as [HTMLElement, HTMLElement];
    expect(within(m6).getByText('1 december 2026')).toBeDefined();
    expect(within(m6).getByText('beslistermijn: ruim, nog 8 dagen')).toBeDefined();
    expect(within(m6).getByText(/De gemeente beslist uiterlijk op 1 december 2026/)).toBeDefined();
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
    fireEvent.click(await screen.findByRole('radio', { name: /^Let op/ }));

    expect((await screen.findByRole('link', { name: '2026-000003' })).getAttribute('href')).toBe(
      '/meldingen/M-3?peildatum=2026-11-16#werkvoorraad-let-op',
    );
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/werkvoorraad'))?.pad).toBe(
      '/api/werkvoorraad?peildatum=2026-11-16',
    );
  });

  it('een ongeldige peildatum wordt genegeerd', async () => {
    window.history.replaceState({}, '', '/?peildatum=morgen');
    render(<App />);

    expect((await screen.findByRole('link', { name: '2026-000003' })).getAttribute('href')).toBe('/meldingen/M-3');
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/werkvoorraad'))?.pad).toBe('/api/werkvoorraad');
  });
});

it('combineert status en termijnsoort, verbreedt tijdelijk en hervat zonder zoektekst', async () => {
  bff.ingelogd();
  bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadMetBeslistermijn);
  window.history.replaceState({}, '', '/?peildatum=2026-11-23');
  const app = render(<App />);
  const zoek = await screen.findByRole('searchbox');
  const aantal = bff.verzoeken.length;
  const kies = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Meer filters' }));
  kies('Status', 'nieuw');
  expect(screen.queryByRole('table')).toBeNull();
  kies('Status', 'in behandeling');
  kies('Termijnsoort', 'beslistermijn');
  expect(within(screen.getByRole('table')).getByRole('link').textContent).toBe('2026-000006');
  const selectie = window.location.hash;
  expect(selectie).not.toBe('');
  fireEvent.change(zoek, { target: { value: '2026-000001' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
  expect(screen.getByRole('link', { name: '2026-000001' }).getAttribute('href')).toBe(
    '/meldingen/M-1?peildatum=2026-11-23' + selectie,
  );
  fireEvent.click(screen.getByRole('button', { name: /Terug naar In behandeling.*Beslistermijn/ }));
  expect(screen.getByDisplayValue(/^Beslistermijn/)).toBeDefined();
  expect(bff.verzoeken).toHaveLength(aantal);
  app.unmount();
  render(<App />);
  await screen.findByRole('table');
  expect(screen.getByDisplayValue(/^In behandeling/)).toBeDefined();
  expect(screen.getByDisplayValue(/^Beslistermijn/)).toBeDefined();
  fireEvent.click(screen.getByRole('button', { name: 'Alles wissen' }));
  expect(window.location.hash).toBe('');
  expect(within(screen.getByRole('table')).getAllByRole('link')).toHaveLength(2);
});

it('AUD-020: toont alleen de open taak en de link op de eigen werkvoorraadregel', async () => {
  bff.ingelogd();
  bff.routes['GET /api/werkvoorraad'] = ok({
    ...werkvoorraad,
    meldingen: werkvoorraad.meldingen.map((m) => (m.id === 'M-1' ? { ...m, taken: ['besluit teruggestuurd'] } : m)),
  });
  render(<App />);
  expect(await screen.findByText('Besluit teruggestuurd')).toBeDefined();
  expect(screen.getByRole('link', { name: 'Bekijk besluit bij melding 2026-000001' }).getAttribute('href')).toBe(
    '/meldingen/M-1/besluit',
  );
  expect(bff.verzoeken.some((v) => v.pad.includes('beschikking'))).toBe(false);
});

describe('op wie een melding wacht en welke taken er openstaan (R-004, AUD-065)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraadWachtOp);
  });
  const kolom = (kop: string) => {
    const tabel = within(screen.getByRole('table'));
    const i = tabel.getAllByRole('columnheader').findIndex((k) => k.textContent === kop);
    return tabel
      .getAllByRole('row')
      .slice(1)
      .map((rij) => within(rij).getAllByRole('cell')[i]?.lastChild?.textContent);
  };

  it('zegt per regel wie aan zet is en noemt de open taken', async () => {
    render(<App />);
    await screen.findByRole('table');
    expect(kolom('Wacht op')).toEqual(['jou', 'toetser', 'besluitvormer', 'jou', 'jou', 'inwoner']);
    expect(screen.getAllByText('jou').every((e) => e.tagName === 'STRONG')).toBe(true);
    expect(kolom('Open taken')).toEqual(['Overdracht', 'geen', 'geen', 'Besluit teruggestuurd', 'geen', 'geen']);
  });

  it('filtert op wie aan zet is, onthoudt dat in het adres en brengt je er vanuit de zaak terug', async () => {
    const lijst = render(<App />);
    const filter = await screen.findByRole('combobox', { name: 'Wacht op' });
    expect(
      within(filter)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Iedereen', 'Jou (3)', 'Inwoner (1)', 'Toetser (1)', 'Besluitvormer (1)']);
    const aantal = bff.verzoeken.length;
    fireEvent.change(filter, { target: { value: 'toetser' } });
    expect(kolom('Melding')).toEqual(['2026-000006']);
    expect(window.location.hash).toBe('#werkvoorraad-wacht-op-toetser');
    expect(bff.verzoeken).toHaveLength(aantal);
    const adres = screen.getByRole('link', { name: '2026-000006' }).getAttribute('href');
    lijst.unmount();
    bff.routes['GET /api/meldingen/M-6'] = ok({ ...meldingZonderHulpvraag, id: 'M-6' });
    window.history.replaceState({}, '', adres);
    render(<App />);
    expect((await screen.findByRole('link', { name: 'Terug naar Wacht op toetser' })).getAttribute('href')).toBe(
      '/#werkvoorraad-wacht-op-toetser',
    );
  });

  it('telt mee met de andere filters', async () => {
    window.history.replaceState({}, '', '/#werkvoorraad-verstreken-wacht-op-consulent');
    render(<App />);
    await screen.findByRole('table');
    expect(kolom('Melding')).toEqual(['2026-000002']);
    fireEvent.change(screen.getByRole('combobox', { name: 'Wacht op' }), { target: { value: 'inwoner' } });
    expect(screen.getByText('Geen meldingen met deze filters.')).toBeDefined();
  });
});

describe('de lijst Afgerond (R-004, AUD-065)', () => {
  beforeEach(() => {
    bff.ingelogd();
    bff.routes['GET /api/werkvoorraad'] = ok(werkvoorraad);
    bff.routes['GET /api/werkvoorraad/afgerond'] = ok(afgerond);
  });
  const tabs = () =>
    within(screen.getByRole('navigation', { name: 'Lijsten van de werkvoorraad' })).getAllByRole('link');
  const apiPaden = () => bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad);

  it('haalt de afgeronde meldingen pas op als je het tabblad opent', async () => {
    window.history.replaceState({}, '', '/?peildatum=2026-11-16');
    const open = render(<App />);
    await screen.findByRole('table');
    expect(apiPaden()).toEqual(['/api/werkvoorraad?peildatum=2026-11-16']);
    expect(tabs().map((t) => [t.textContent, t.getAttribute('href'), t.getAttribute('aria-current')])).toEqual([
      ['Open', '/?peildatum=2026-11-16', 'page'],
      ['Afgerond', '/afgerond?peildatum=2026-11-16', null],
    ]);
    open.unmount();
    window.history.replaceState({}, '', '/afgerond?peildatum=2026-11-16');
    render(<App />);
    const rijen = within(await screen.findByRole('table', { name: /^Afgeronde meldingen/ })).getAllByRole('row');
    expect(
      rijen.slice(1).map((r) =>
        within(r)
          .getAllByRole('cell')
          .map((c) => c.lastChild?.textContent),
      ),
    ).toEqual([
      ['2026-000022', '14 september 2026', '12 november 2026', 'besluit bekendgemaakt'],
      ['2026-000021', '7 september 2026', '29 oktober 2026', 'aanvraag ingetrokken'],
      ['2026-000020', '19 oktober 2026', '22 oktober 2026', 'doorgestuurd'],
      ['2026-000019', '6 juli 2026', '8 oktober 2026', 'zaak gesloten'],
    ]);
    expect(apiPaden().at(-1)).toBe('/api/werkvoorraad/afgerond?peildatum=2026-11-16');
    expect(tabs()[1]?.getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Werkvoorraad, afgerond');
    expect(screen.getByRole('link', { name: 'Mijn werkvoorraad' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: onderzoek.')).toBeDefined();
    expect(screen.queryByRole('button', { name: /uitleg bij de termijnen/ })).toBeNull();
  });

  it('de zaak leidt terug naar Afgerond', async () => {
    window.history.replaceState({}, '', '/afgerond');
    const lijst = render(<App />);
    const adres = (await screen.findByRole('link', { name: '2026-000022' })).getAttribute('href');
    expect(adres).toBe('/meldingen/M-22#afgerond');
    lijst.unmount();
    bff.routes['GET /api/meldingen/M-22'] = ok({ ...meldingZonderHulpvraag, id: 'M-22' });
    window.history.replaceState({}, '', adres);
    render(<App />);
    expect((await screen.findByRole('link', { name: 'Terug naar Afgerond' })).getAttribute('href')).toBe('/afgerond');
  });

  it('zoekt op zaaknummer en bladert per vijftien, zonder nieuwe raadpleging', async () => {
    bff.routes['GET /api/werkvoorraad/afgerond'] = ok(veelAfgerond);
    window.history.replaceState({}, '', '/afgerond');
    render(<App />);
    expect(await screen.findByText('18 meldingen, het laatst afgerond bovenaan')).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Volgende' }));
    expect(screen.getByText('16 tot en met 18 van 18')).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe('lijst'));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '2026-205' } });
    expect(within(screen.getByRole('table')).getByRole('link').textContent).toBe('2026-000205');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '999' } });
    expect(screen.getByText(/^Geen meldingen gevonden/)).toBeDefined();
    expect(apiPaden()).toHaveLength(1);
  });

  it('is er niets afgerond, dan zegt de lijst dat, met de weg terug naar Open', async () => {
    bff.routes['GET /api/werkvoorraad/afgerond'] = ok(nietsAfgerond);
    window.history.replaceState({}, '', '/afgerond');
    render(<App />);
    expect(await screen.findByText(/geen meldingen van jou die de afgelopen zes weken zijn afgerond/)).toBeDefined();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(tabs()[0]?.getAttribute('href')).toBe('/');
  });

  it('ook zonder open meldingen is Afgerond te openen', async () => {
    bff.routes['GET /api/werkvoorraad'] = ok(legeWerkvoorraad);
    render(<App />);
    await screen.findByText('Er zijn geen open meldingen aan jou toegewezen.');
    expect(tabs()[1]?.getAttribute('href')).toBe('/afgerond');
  });

  it('lukt het ophalen niet: een foutmelding, met de weg terug naar Open', async () => {
    bff.routes['GET /api/werkvoorraad/afgerond'] = () => ({ status: 500 });
    window.history.replaceState({}, '', '/afgerond');
    render(<App />);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'De afgeronde meldingen konden niet worden opgehaald',
    );
    expect(tabs()[0]?.getAttribute('href')).toBe('/');
    expect(screen.queryByText(/blijft hier nog zes weken/)).toBeNull();
  });
});
