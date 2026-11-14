import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import {
  meldingInBehandeling,
  meldingNaDeTermijn,
  meldingZonderEinddatum,
  meldingZonderHulpvraag,
  nieuweMelding,
} from './voorbeelden/melding';

// De zaak (W2) in elke toestand, op `/meldingen/:id`.

const bff = gebruikNepBff();

/** Opent de zaak en wacht tot de melding er staat. */
async function open(id: string, zoek = ''): Promise<void> {
  window.history.replaceState({}, '', `/meldingen/${id}${zoek}`);
  render(<App />);
  await screen.findByRole('region', { name: 'Termijnen' });
}

/** De waarde naast een begrip in een gegevenslijst. */
const waarde = (begrip: string): string | null | undefined =>
  screen.getAllByRole('term').find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;

beforeEach(() => {
  bff.ingelogd();
  bff.routes['GET /api/meldingen/M-3'] = ok(nieuweMelding);
  bff.routes['GET /api/meldingen/M-1'] = ok(meldingInBehandeling);
  bff.routes['GET /api/meldingen/M-5'] = ok(meldingZonderHulpvraag);
  bff.routes['GET /api/meldingen/M-7'] = ok(meldingNaDeTermijn);
  bff.routes['GET /api/meldingen/M-9'] = ok(meldingZonderEinddatum);
});

describe('een nieuwe melding', () => {
  it('kop met status, hulpvraag, termijnen, nog geen onderzoek en geen taken, en de knop oppakken', async () => {
    await open('M-3', '?peildatum=2026-11-16');

    expect(screen.getByRole('heading', { level: 1, name: 'Melding M-3' })).toBeDefined();
    expect(waarde('Status')).toBe('nieuw');
    const hulpvraag = screen.getByRole('region', { name: 'Hulpvraag' });
    expect(within(hulpvraag).getByText(/ik kan mijn huis niet meer zelf schoonhouden/)).toBeDefined();
    const termijnen = within(screen.getByRole('region', { name: 'Termijnen' }));
    expect(termijnen.getByText('12 oktober 2026')).toBeDefined();
    expect(termijnen.getByText('23 november 2026')).toBeDefined();
    expect(termijnen.getByText('let op, nog 7 dagen')).toBeDefined();
    expect(termijnen.getByText(/zes weken na de melding van 12 oktober 2026/)).toBeDefined();
    expect(waarde('Onderzoek uitgevoerd')).toBe('Nog niet: er is nog geen verslag verstrekt.');
    const taken = within(screen.getByRole('region', { name: 'Taken' }));
    expect(taken.getByText('Er zijn geen taken bij deze melding.')).toBeDefined();
    expect(taken.queryByRole('table')).toBeNull();
    expect(screen.getByRole('button', { name: 'Oppakken melding M-3' })).toBeDefined();
  });

  it('één verzoek naar de API, met de peildatum; het verslag vraagt het scherm niet op', async () => {
    await open('M-3', '?peildatum=2026-11-16');

    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
      '/api/meldingen/M-3?peildatum=2026-11-16',
    ]);
    expect(screen.getByRole('link', { name: 'Terug naar de werkvoorraad' }).getAttribute('href')).toBe(
      '/?peildatum=2026-11-16',
    );
  });

  it('een link naar het verslag van het onderzoek, met de peildatum (W4)', async () => {
    await open('M-3', '?peildatum=2026-11-16');

    const verslag = within(screen.getByRole('region', { name: 'Verslag' }));
    expect(verslag.getByRole('link', { name: 'Verslag van het onderzoek' }).getAttribute('href')).toBe(
      '/meldingen/M-3/verslag?peildatum=2026-11-16',
    );
  });

  it('oppakken: daarna in behandeling, met een bevestiging en zonder knop', async () => {
    let opgepakt = false;
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => {
      opgepakt = true;
      return { status: 200, lichaam: { id: 'M-3', status: 'in behandeling' } };
    };
    bff.routes['GET /api/meldingen/M-3'] = () => ({
      status: 200,
      lichaam: { ...nieuweMelding, status: opgepakt ? 'in behandeling' : 'nieuw' },
    });
    await open('M-3');

    fireEvent.click(screen.getByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 is opgepakt');
    expect(await screen.findByText('in behandeling')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding M-3' })).toBeNull();
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('x-werkplek')).toBe('1');
  });

  it('oppakken lukt niet meer: een bevestiging met de reden, geen fout', async () => {
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({ status: 409, lichaam: { message: 'afgerond' } });
    await open('M-3');

    fireEvent.click(screen.getByRole('button', { name: 'Oppakken melding M-3' }));

    expect((await screen.findByRole('status')).textContent).toContain('Melding M-3 kan niet meer worden opgepakt');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('een melding in behandeling', () => {
  it('het onderzoek is uitgevoerd, binnen de termijn', async () => {
    await open('M-1');

    expect(waarde('Status')).toBe('in behandeling');
    expect(waarde('Onderzoek uitgevoerd')).toBe('Uitgevoerd op 12 november 2026, binnen de termijn.');
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });

  it('de hulpvraag met haar regeleinden, zoals de inwoner hem schreef', async () => {
    await open('M-1');

    const tekst = within(screen.getByRole('region', { name: 'Hulpvraag' })).getByText(/boodschappen/);
    expect(tekst.textContent).toBe(meldingInBehandeling.hulpvraag);
    expect(tekst.className).toContain('uitvoeringsplatform-vrije-tekst');
  });

  it('de taken met soort en status, in de volgorde van de API, zonder link en zonder eigenaar', async () => {
    await open('M-1');

    const tabel = within(screen.getByRole('region', { name: 'Taken' })).getByRole('table', {
      name: 'Taken bij melding M-1',
    });
    expect(
      within(tabel)
        .getAllByRole('columnheader')
        .map((k) => k.textContent),
    ).toEqual(['Taak', 'Status']);
    const rijen = within(tabel).getAllByRole('row').slice(1);
    expect(
      rijen.map((r) =>
        within(r)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ),
    ).toEqual([
      ['Overdracht', 'open'],
      ['Correctieverzoek', 'afgehandeld'],
      ['Correctieverzoek', 'open'],
    ]);
    expect(within(tabel).queryByRole('link')).toBeNull();
    expect(screen.queryByText('C-15')).toBeNull();
  });
});

describe('andere toestanden van de zaak', () => {
  it('zonder hulpvraag: dat staat er', async () => {
    await open('M-5');

    expect(
      within(screen.getByRole('region', { name: 'Hulpvraag' })).getByText('Geen hulpvraag vastgelegd.'),
    ).toBeDefined();
  });

  it('onderzoek na het einde van de termijn', async () => {
    await open('M-7');

    expect(screen.getByText('verstreken, 7 dagen geleden')).toBeDefined();
    expect(waarde('Onderzoek uitgevoerd')).toBe('Uitgevoerd op 12 november 2026, na het einde van de termijn.');
  });

  it('zonder einddatum: onbekend, geen badge, en niet te bepalen of het onderzoek op tijd was', async () => {
    await open('M-9');

    expect(waarde('Einde onderzoek')).toBe('onbekend');
    expect(screen.getByText(/feestdagentabel dekt 2028 niet volledig/)).toBeDefined();
    expect(screen.queryByText(/^(ruim|let op|vandaag|verstreken)/)).toBeNull();
    expect(waarde('Onderzoek uitgevoerd')).toBe(
      'Uitgevoerd op 20 december 2027. Of dat binnen de termijn was, is niet te bepalen.',
    );
  });

  it('niet gevonden of niet aan jou toegewezen: een melding, geen gegevens en geen knop', async () => {
    window.history.replaceState({}, '', '/meldingen/M-2');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('Deze melding is niet gevonden');
    expect(screen.getByRole('heading', { level: 1, name: 'Melding M-2' })).toBeDefined();
    expect(screen.queryByRole('region')).toBeNull();
    expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
  });

  it('lukt het ophalen niet: een foutmelding', async () => {
    bff.routes['GET /api/meldingen/M-3'] = () => ({ status: 500 });
    window.history.replaceState({}, '', '/meldingen/M-3');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De melding kon niet worden opgehaald');
  });

  it('een antwoord dat niet bij het schema past (een onbekende soort taak): een foutmelding, geen halve zaak', async () => {
    bff.routes['GET /api/meldingen/M-3'] = ok({
      ...nieuweMelding,
      taken: [{ id: 't', soort: 'onbekend', correctieverzoek: null, status: 'open', eigenaar: null }],
    });
    window.history.replaceState({}, '', '/meldingen/M-3');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toContain('De melding kon niet worden opgehaald');
    expect(screen.queryByRole('region')).toBeNull();
  });

  it('een ID met tekens die in een adres gecodeerd zijn: gedecodeerd in de kop, gecodeerd naar de API', async () => {
    bff.routes['GET /api/meldingen/M%2010'] = ok({ ...nieuweMelding, id: 'M 10' });
    window.history.replaceState({}, '', '/meldingen/M%2010');
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Melding M 10' })).toBeDefined();
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/'))?.pad).toBe('/api/meldingen/M%2010');
  });
});
