import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { consulentC15 } from './voorbeelden/medewerker';
import {
  afgerondeMeldingMetBewaring,
  meldingInBehandeling,
  meldingMetAanvraag,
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
  bff.routes['GET /api/meldingen/M-6'] = ok(meldingMetAanvraag);
  bff.routes['GET /api/meldingen/M-10'] = ok(afgerondeMeldingMetBewaring);
  bff.routes['GET /api/ik'] = ok(consulentC15);
});

describe('de aanvraag en het besluit (R-027, W6)', () => {
  it('een link naar het scherm Besluit voorbereiden, met de peildatum; de zaak vraagt de beschikking niet op', async () => {
    await open('M-1', '?peildatum=2026-11-16');

    const link = within(screen.getByRole('region', { name: 'Aanvraag en besluit' })).getByRole('link');
    expect(link.getAttribute('href')).toBe('/meldingen/M-1/besluit?peildatum=2026-11-16');
    expect(bff.verzoeken.some((v) => v.pad.includes('/beschikking'))).toBe(false);
  });

  it('zonder aanvraag alleen het einde van het onderzoek', async () => {
    await open('M-1');

    expect(waarde('Einde onderzoek')).toBe('14 december 2026');
    expect(waarde('Einde beslistermijn')).toBeUndefined();
  });

  it('met een aanvraag loopt de beslistermijn: beide einddatums, en de badge noemt de beslistermijn', async () => {
    await open('M-6');

    expect(waarde('Einde onderzoek')).toBe('1 december 2026');
    expect(waarde('Einde beslistermijn')).toBe('1 december 2026');
    expect(screen.getByText('beslistermijn: ruim, nog 8 dagen')).toBeDefined();
    expect(screen.getByText(/^De gemeente beslist uiterlijk op 1 december 2026/)).toBeDefined();
  });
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

  /** De cellen van elke rij van de tabel met taken. */
  const takenrijen = async (): Promise<(string | null)[][]> => {
    const tabel = await within(screen.getByRole('region', { name: 'Taken' })).findByRole('table', {
      name: 'Taken bij melding M-1',
    });
    return within(tabel)
      .getAllByRole('row')
      .slice(1)
      .map((r) =>
        within(r)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      );
  };

  it('de taken met soort, status en van wie, in de volgorde van de API; nooit het ID van de eigenaar (V4)', async () => {
    await open('M-1');

    const rijen = await takenrijen();
    const tabel = within(screen.getByRole('table', { name: 'Taken bij melding M-1' }));
    expect(tabel.getAllByRole('columnheader').map((k) => k.textContent)).toEqual(['Taak', 'Status', 'Van wie']);
    expect(rijen).toEqual([
      ['Overdracht', 'open', 'van jou'],
      ['Correctieverzoek', 'afgehandeld', 'van een collega'],
      ['Correctieverzoek', 'open', 'van jou'],
    ]);
    expect(screen.queryByText(/C-15|C-22/)).toBeNull();
  });

  it('van wie: de eigenaar vergeleken met het ID uit /api/ik, één verzoek erbij, zonder auditregel', async () => {
    await open('M-1');
    await takenrijen();

    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
      '/api/meldingen/M-1',
      '/api/ik',
    ]);
  });

  it('een taak correctieverzoek is een link naar het verzoek op het verslag, met de peildatum; een overdracht niet', async () => {
    await open('M-1', '?peildatum=2026-11-16');
    await takenrijen();

    const links = within(screen.getByRole('table', { name: 'Taken bij melding M-1' })).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Correctieverzoek', '/meldingen/M-1/verslag?peildatum=2026-11-16#correctieverzoek-CV-1'],
      ['Correctieverzoek', '/meldingen/M-1/verslag?peildatum=2026-11-16#correctieverzoek-CV-2'],
    ]);
  });

  it('een open taak bij een melding zonder toewijzing is van niemand', async () => {
    bff.routes['GET /api/meldingen/M-1'] = ok({
      ...meldingInBehandeling,
      taken: [{ id: 't', soort: 'overdracht', correctieverzoek: null, status: 'open', eigenaar: null }],
    });
    await open('M-1');

    expect(await takenrijen()).toEqual([['Overdracht', 'open', 'van niemand']]);
  });

  it('een mogelijke dubbele persoon staat bij de taken, zonder link en zonder iets van de kandidaat (besluit 4)', async () => {
    bff.routes['GET /api/meldingen/M-1'] = ok({
      ...meldingInBehandeling,
      taken: [
        { id: 't', soort: 'mogelijke dubbele persoon', correctieverzoek: null, status: 'open', eigenaar: 'C-15' },
      ],
    });
    await open('M-1');

    expect(await takenrijen()).toEqual([['Mogelijke dubbele persoon', 'open', 'van jou']]);
    expect(within(screen.getByRole('table', { name: 'Taken bij melding M-1' })).queryByRole('link')).toBeNull();
  });

  it('lukt /api/ik niet: van wie is onbekend, de rest van de zaak staat er', async () => {
    bff.routes['GET /api/ik'] = () => ({ status: 500 });
    await open('M-1');

    await waitFor(async () =>
      expect(await takenrijen()).toEqual([
        ['Overdracht', 'open', 'onbekend'],
        ['Correctieverzoek', 'afgehandeld', 'onbekend'],
        ['Correctieverzoek', 'open', 'onbekend'],
      ]),
    );
    expect(screen.queryByRole('alert')).toBeNull();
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

    // De kop komt uit het adres en staat er al vóór het verzoek; wacht op wat pas na het antwoord verschijnt.
    await screen.findByRole('region', { name: 'Termijnen' });
    expect(screen.getByRole('heading', { level: 1, name: 'Melding M 10' })).toBeDefined();
    expect(bff.verzoeken.find((v) => v.pad.startsWith('/api/'))?.pad).toBe('/api/meldingen/M%2010');
  });
});

// R-034 van archief (docs/context/archief/regels.md; ADR-0040): de bewaring komt uit de API, het scherm rekent niets uit.
describe('bewaren en vernietigen (R-034)', () => {
  it('een afgehandelde zaak: de categorie, de grondslag, de laatste wijziging en de vroegste dag van vernietigen (GC-172)', async () => {
    await open('M-10');

    const kaart = within(screen.getByRole('region', { name: 'Bewaren en vernietigen' }));
    expect(waarde('Categorie')).toBe('8.1.1 Wmo-voorziening verstrekt');
    expect(waarde('Grondslag')).toBe('Wmo 2015 art. 5.3.4');
    expect(waarde('Laatste wijziging')).toBe('15 februari 2027');
    expect(waarde('Vroegste dag van vernietigen')).toBe('15 februari 2042');
    expect(kaart.queryByText(/Geen categorie/)).toBeNull();
    // Geen eigen verzoek: de bewaring zit in het antwoord van de zaak, dus er komt geen raadpleging bij.
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual(['/api/meldingen/M-10']);
  });

  it('een melding die nog loopt: geen categorie en geen dag (GC-176)', async () => {
    await open('M-1');

    const kaart = within(screen.getByRole('region', { name: 'Bewaren en vernietigen' }));
    expect(kaart.getByText(/^Geen categorie: deze zaak heeft nog geen bewaartermijn/)).toBeDefined();
    expect(waarde('Vroegste dag van vernietigen')).toBeUndefined();
  });
});
