import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  onderzoekNogOpen,
  nieuweMelding,
} from './voorbeelden/melding';
import { metIntrekking, perPost } from './voorbeelden/besluitmomenten';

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

it('geeft op smalle schermen de hulpvraag en de links voorrang op het zaakverloop', async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal('matchMedia', (query: string) => {
    expect(query).toBe('(max-width: 62rem)');
    return media;
  });
  await open('M-1');
  function wissel(smal: boolean) {
    act(() => {
      media.matches = smal;
      media.dispatchEvent(Object.assign(new Event('change'), { matches: smal }));
    });
  }
  const koppen = () => screen.getAllByRole('heading', { level: 2 }).map((kop) => kop.textContent);
  const documenten = () => screen.getByRole('link', { name: 'Documenten' });
  const breed = ['Termijnen', 'Taken', 'Zaakverloop', 'Hulpvraag', 'Zaakonderdelen', 'Bewaren en vernietigen'];
  expect(koppen()).toEqual(breed);
  documenten().focus();
  wissel(true);
  expect(document.activeElement).toBe(documenten());
  expect(koppen()).toEqual([
    'Termijnen',
    'Taken',
    'Hulpvraag',
    'Zaakonderdelen',
    'Zaakverloop',
    'Bewaren en vernietigen',
  ]);
  wissel(false);
  expect(koppen()).toEqual(breed);
  expect(document.activeElement).toBe(documenten());
});

describe('de aanvraag en het besluit (R-027, W6)', () => {
  it('een link naar het scherm Besluit voorbereiden, met de peildatum; de zaak vraagt de beschikking niet op', async () => {
    await open('M-1', '?peildatum=2026-11-16');

    const link = within(screen.getByRole('region', { name: 'Zaakonderdelen' })).getByRole('link', {
      name: 'Aanvraag en besluit',
    });
    expect(link.getAttribute('href')).toBe('/meldingen/M-1/besluit?peildatum=2026-11-16');
    expect(bff.verzoeken.some((v) => v.pad.includes('/beschikking'))).toBe(false);
  });

  it('leest besluitmomenten pas op verzoek en houdt de peildatum vast', async () => {
    const pad = '/api/meldingen/M-6/beschikking/momenten';
    bff.routes['GET ' + pad] = ok([
      { dag: '2026-11-18', soort: 'aangeboden' },
      { dag: '2026-11-19', soort: 'teruggestuurd' },
      { dag: '2026-11-20', soort: 'aangeboden' },
      { dag: '2026-11-21', soort: 'goedgekeurd' },
      { dag: '2026-11-22', soort: 'bekendgemaakt' },
    ]);
    await open('M-6', '?peildatum=2026-11-23');
    const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
    expect(bff.verzoeken.some((v) => v.pad.includes('/beschikking'))).toBe(false);
    expect(verloop.getByText(/besluit voorbereiden/)).toBeDefined();
    fireEvent.click(verloop.getByRole('button', { name: 'Toon besluitmomenten' }));
    await verloop.findByText('Beschikking vastgesteld en bekendgemaakt');
    expect(verloop.getAllByRole('listitem').map((item) => item.querySelector('strong')?.textContent)).toEqual([
      'Beschikking vastgesteld en bekendgemaakt',
      'Conceptbesluit goedgekeurd',
      'Conceptbesluit aangeboden',
      'Conceptbesluit teruggestuurd',
      'Conceptbesluit aangeboden',
      'Aanvraag ontvangen',
      'Verslag verstrekt',
      'Melding ontvangen',
    ]);
    expect(bff.verzoeken.filter((v) => v.pad.includes('/beschikking')).map((v) => v.pad)).toEqual([
      pad + '?peildatum=2026-11-23',
    ]);
  });

  it('een beschikking per post: vaststellen en versturen zijn twee momenten (R-030)', async () => {
    await open('M-6');
    const verloop = within(await screen.findByRole('region', { name: 'Zaakverloop' }));
    bff.routes['GET /api/meldingen/M-6/beschikking/momenten'] = ok(perPost);
    fireEvent.click(verloop.getByRole('button', { name: 'Toon besluitmomenten' }));
    expect(await verloop.findByText('Beschikking per post verstuurd')).toBeDefined();
    expect(verloop.getByText('Beschikking vastgesteld')).toBeDefined();
    expect(verloop.queryByText('Beschikking vastgesteld en bekendgemaakt')).toBeNull();
  });

  it('een ingetrokken aanvraag staat als moment in het zaakverloop (R-048)', async () => {
    await open('M-6');
    const verloop = within(await screen.findByRole('region', { name: 'Zaakverloop' }));
    bff.routes['GET /api/meldingen/M-6/beschikking/momenten'] = ok(metIntrekking);
    fireEvent.click(verloop.getByRole('button', { name: 'Toon besluitmomenten' }));
    expect(await verloop.findByText('Aanvraag ingetrokken')).toBeDefined();
  });

  it('bij geweigerde toegang blijft het zaakverloop leesbaar en een leeg antwoord is herkenbaar', async () => {
    await open('M-6');
    fireEvent.click(screen.getByRole('button', { name: 'Toon besluitmomenten' }));
    await screen.findByText('Je kunt de besluitmomenten niet bekijken.');
    expect(screen.getByText('Aanvraag ontvangen')).toBeDefined();
    bff.routes['GET /api/meldingen/M-6/beschikking/momenten'] = ok([]);
    fireEvent.click(screen.getByRole('button', { name: 'Toon besluitmomenten' }));
    await screen.findByText('Er zijn nog geen besluitmomenten op deze peildatum.');
  });

  it('toont stappen op één dag in omgekeerde procesvolgorde en controleert toegang opnieuw na verbergen', async () => {
    const route = 'GET /api/meldingen/M-6/beschikking/momenten';
    bff.routes[route] = ok(
      ['aangeboden', 'goedgekeurd', 'bekendgemaakt'].map((soort) => ({ dag: '2026-11-18', soort })),
    );
    await open('M-6');
    fireEvent.click(screen.getByRole('button', { name: 'Toon besluitmomenten' }));
    await screen.findByText('Conceptbesluit goedgekeurd');
    const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
    expect(verloop.getAllByRole('listitem')[0]?.textContent).toContain('Beschikking vastgesteld en bekendgemaakt');
    fireEvent.click(screen.getByRole('button', { name: 'Verberg besluitmomenten' }));
    bff.routes[route] = () => ({ status: 404 });
    fireEvent.click(screen.getByRole('button', { name: 'Toon besluitmomenten' }));
    await screen.findByText('Je kunt de besluitmomenten niet bekijken.');
    expect(screen.queryByText('Conceptbesluit goedgekeurd')).toBeNull();
  });

  it('zonder aanvraag alleen het einde van het onderzoek', async () => {
    await open('M-1');
    expect(screen.queryByRole('button', { name: 'Toon besluitmomenten' })).toBeNull();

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

    expect(screen.getByRole('heading', { level: 1, name: 'Melding 2026-000003' })).toBeDefined();
    expect(screen.getByText('Cliënt: Kees de Hoop, geboren op 19 april 1967')).toBeDefined();
    expect(document.title).not.toContain('Kees');
    expect(waarde('Status')).toBe('nieuw');
    const hulpvraag = screen.getByRole('region', { name: 'Hulpvraag' });
    expect(within(hulpvraag).getByText(/ik kan mijn huis niet meer zelf schoonhouden/)).toBeDefined();
    const termijnen = within(screen.getByRole('region', { name: 'Termijnen' }));
    expect(within(screen.getByRole('region', { name: 'Zaakverloop' })).getByText('12 oktober 2026')).toBeDefined();
    expect(termijnen.getByText('23 november 2026')).toBeDefined();
    expect(termijnen.getByText('let op, nog 7 dagen')).toBeDefined();
    expect(termijnen.getByText(/zes weken na de melding van 12 oktober 2026/)).toBeDefined();
    expect(waarde('Onderzoek uitgevoerd')).toBe('Nog niet: er is nog geen verslag verstrekt.');
    const taken = within(screen.getByRole('region', { name: 'Taken' }));
    expect(taken.getByText('Er zijn geen taken bij deze melding.')).toBeDefined();
    expect(taken.queryByRole('table')).toBeNull();
    expect(screen.getByRole('button', { name: 'Oppakken melding 2026-000003' })).toBeDefined();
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

    const verslag = within(screen.getByRole('region', { name: 'Zaakonderdelen' }));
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

    fireEvent.click(screen.getByRole('button', { name: 'Oppakken melding 2026-000003' }));

    expect(await screen.findByText(/Melding 2026-000003 is opgepakt/)).toBeDefined();
    expect(await screen.findByText('in behandeling')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Oppakken melding 2026-000003' })).toBeNull();
    const post = bff.verzoeken.find((v) => v.methode === 'POST');
    expect(post?.headers.get('x-werkplek')).toBe('1');
  });

  it('oppakken start één keer en brengt de focus naar de bevestiging als de knop verdwijnt', async () => {
    await open('M-3');
    bff.routes['POST /api/meldingen/M-3/oppakken'] = ok({ id: 'M-3', status: 'in behandeling' });
    bff.routes['GET /api/meldingen/M-3'] = ok({ ...nieuweMelding, status: 'in behandeling' });
    const knop = screen.getByRole('button', { name: 'Oppakken melding 2026-000003' });
    knop.focus();
    fireEvent.click(knop);
    fireEvent.click(knop);
    await screen.findByText('in behandeling');
    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toHaveLength(1);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status')));
  });

  it.each([403, 404, 500])(
    'na wegvallen van de zaak bij vernieuwen (%i) verdwijnen alle gegevens en acties',
    async (status) => {
      await open('M-3');
      bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({ status: 404 });
      bff.routes['GET /api/meldingen/M-3'] = () => ({ status });
      const terug = screen.getByRole('link', { name: 'Terug naar de werkvoorraad' });
      const knop = screen.getByRole('button', { name: 'Oppakken melding 2026-000003' });
      knop.focus();
      fireEvent.click(knop);
      terug.focus();
      await screen.findByRole('alert');
      expect(document.activeElement).toBe(terug);
      expect(screen.queryByRole('region')).toBeNull();
      expect(screen.queryByRole('button', { name: /Oppakken/ })).toBeNull();
      expect(screen.queryByText(/heupoperatie/)).toBeNull();
    },
  );

  it('oppakken lukt niet meer: een bevestiging met de reden, geen fout', async () => {
    bff.routes['POST /api/meldingen/M-3/oppakken'] = () => ({ status: 409, lichaam: { message: 'afgerond' } });
    await open('M-3');

    fireEvent.click(screen.getByRole('button', { name: 'Oppakken melding 2026-000003' }));

    expect(await screen.findByText(/Melding 2026-000003 kan niet meer worden opgepakt/)).toBeDefined();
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
      name: 'Taken bij melding 2026-000001',
    });
    return within(tabel)
      .getAllByRole('row')
      .slice(1)
      .map((r) =>
        within(r)
          .getAllByRole('cell')
          .map((c) => c.querySelector('a')?.textContent ?? c.textContent),
      );
  };

  it('eerst de open taken in API-volgorde en afgehandelde taken op verzoek, zonder eigenaars-ID (V4)', async () => {
    await open('M-1');

    const rijen = await takenrijen();
    const tabel = within(screen.getByRole('table', { name: 'Taken bij melding 2026-000001' }));
    expect(tabel.getAllByRole('columnheader').map((k) => k.textContent)).toEqual([
      'Taak',
      'Status',
      'Van wie',
      'Actie',
    ]);
    expect(rijen).toEqual([
      ['Overdracht', 'open', 'van jou', 'Open in Mijn taken'],
      ['Correctieverzoek', 'open', 'van jou', 'Bekijk correctieverzoek'],
    ]);
    const historie = screen.getByText('Afgehandelde taken (1)');
    expect(historie.closest('details')?.open).toBe(false);
    fireEvent.click(historie);
    const afgehandeld = within(screen.getByRole('table', { name: 'Afgehandelde taken bij melding 2026-000001' }));
    expect(afgehandeld.getAllByRole('cell').map((c) => c.textContent)).toEqual([
      'Correctieverzoek',
      'afgehandeld',
      'van een collega',
      'Bekijk correctieverzoek',
    ]);
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
      '/api/meldingen/M-1',
      '/api/ik',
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

  it('linkt naar de juiste taak en naar elk correctieverzoek, ook na afhandeling, met de peildatum', async () => {
    await open('M-1', '?peildatum=2026-11-16');
    await takenrijen();
    fireEvent.click(screen.getByText('Afgehandelde taken (1)'));
    const links = within(screen.getByRole('region', { name: 'Taken' })).getAllByRole('link');
    expect(links.map((l) => [l.textContent, l.getAttribute('href')])).toEqual([
      ['Open in Mijn taken', '/taken?peildatum=2026-11-16#taak-taak-OV-1'],
      ['Bekijk correctieverzoek', '/meldingen/M-1/verslag?peildatum=2026-11-16#correctieverzoek-CV-2'],
      ['Bekijk correctieverzoek', '/meldingen/M-1/verslag?peildatum=2026-11-16#correctieverzoek-CV-1'],
    ]);
    expect(bff.verzoeken.some((v) => v.methode === 'POST')).toBe(false);
  });

  it('toont verslag- en documentmomenten per dag zonder extra raadpleging', async () => {
    await open('M-1', '?peildatum=2026-11-16');
    const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
    expect(
      verloop
        .getAllByRole('listitem')
        .map((item) => [item.querySelector('strong')?.textContent, item.querySelector('time')?.dateTime]),
    ).toEqual([
      ['Document vrijgegeven aan de inwoner', '2026-11-16'],
      ['Correctieverzoek ontvangen', '2026-11-15'],
      ['Reactie op verslag ontvangen', '2026-11-15'],
      ['Correctieverzoek afgehandeld', '2026-11-14'],
      ['Correctieverzoek ontvangen', '2026-11-13'],
      ['Reactie op verslag ontvangen', '2026-11-13'],
      ['Verslag verstrekt', '2026-11-12'],
      ['Document toegevoegd', '2026-11-12'],
      ['2 documenten toegevoegd', '2026-11-05'],
      ['Melding ontvangen', '2026-11-02'],
    ]);
    expect(bff.verzoeken.some((v) => v.pad.includes('/documenten'))).toBe(false);
  });

  it.each([
    [{ naam: 'Daan Vermeer' }, 'Vorige consulent: Daan Vermeer'],
    [{ naam: null }, 'Vorige consulent: naam onbekend'],
    [null, undefined],
  ])('van wie de melding komt (R-010, AUD-067): %j', async (vorigeConsulent, tekst) => {
    bff.routes['GET /api/meldingen/M-1'] = ok({ ...meldingInBehandeling, vorigeConsulent });
    await open('M-1');
    expect(screen.queryByText(/^Vorige consulent/)?.textContent).toBe(tekst);
  });

  it('telt reacties en correctieverzoeken op dezelfde dag afzonderlijk per soort', async () => {
    const dag = '2026-11-15';
    const momenten = ['reactie', 'correctieverzoek', 'afhandeling'].map((soort) => ({ dag, soort }));
    bff.routes['GET /api/meldingen/M-1'] = ok({ ...meldingInBehandeling, verslagmomenten: [...momenten, ...momenten] });
    await open('M-1');
    const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
    expect(verloop.getByText('2 reacties op verslag ontvangen')).toBeDefined();
    expect(verloop.getByText('2 correctieverzoeken ontvangen')).toBeDefined();
    expect(verloop.getByText('2 correctieverzoeken afgehandeld')).toBeDefined();
  });

  it('het zaakverloop toont de ontvangen aanvraag zonder deadline of extra verzoek', async () => {
    await open('M-6', '?peildatum=2026-11-23');
    const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
    expect(
      verloop
        .getAllByRole('listitem')
        .map((item) => [item.querySelector('strong')?.textContent, item.querySelector('time')?.dateTime]),
    ).toEqual([
      ['Aanvraag ontvangen', '2026-11-17'],
      ['Verslag verstrekt', '2026-11-12'],
      ['Melding ontvangen', '2026-10-20'],
    ]);
    expect(screen.getByRole('link', { name: 'Documenten' }).getAttribute('href')).toBe(
      '/meldingen/M-6/documenten?peildatum=2026-11-23',
    );
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
      '/api/meldingen/M-6?peildatum=2026-11-23',
    ]);
  });

  it('een later verstrekt verslag staat boven de aanvraag', async () => {
    bff.routes['GET /api/meldingen/M-6'] = ok({
      ...meldingMetAanvraag,
      onderzoek: { uitgevoerdOp: '2026-12-04T10:00:00.000Z', dag: '2026-12-04', binnenTermijn: 'nee' },
      aanvraagdatum: '2026-12-02',
    });
    await open('M-6');
    const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
    expect(verloop.getAllByRole('listitem').map((item) => item.querySelector('time')?.dateTime)).toEqual([
      '2026-12-04',
      '2026-12-02',
      '2026-10-20',
    ]);
  });

  it('een afgeronde zaak met een open retourtaak houdt de taak bereikbaar zonder lopende aftelling', async () => {
    bff.routes['GET /api/meldingen/M-10'] = ok({
      ...afgerondeMeldingMetBewaring,
      taken: [
        {
          id: 'T/6',
          soort: 'retourbericht',
          status: 'open',
          eigenaar: 'C-15',
          correctieverzoek: null,
          retourbericht: { aanleiding: 'niet verzonden', retourcodes: [] },
        },
        { id: 'T-8', soort: 'overdracht', status: 'afgehandeld', eigenaar: 'C-15', correctieverzoek: null },
      ],
    });
    await open('M-10');
    const actie = await screen.findByRole('link', { name: /Open in Mijn taken/ });
    expect(actie.getAttribute('href')).toBe('/taken#taak-T%2F6');
    expect(waarde('Status')).toBe('afgerond');
    expect(screen.getByText('Geen lopende termijn')).toBeDefined();
    expect(screen.getByText(/De toewijzing is na drie werkdagen/)).toBeDefined();
    expect(screen.getByText('Uitleg over de termijn').closest('details')?.open).toBe(false);
    fireEvent.click(screen.getByText('Uitleg over de termijn'));
    expect(waarde('Einde beslistermijn')).toBe('22 februari 2027');
    expect(screen.queryByText(/nog 7 dagen/)).toBeNull();
    expect(waarde('Vroegste dag van vernietigen')).toBe('15 februari 2042');
    fireEvent.click(screen.getByText('Afgehandelde taken (1)'));
    expect(within(screen.getByRole('region', { name: 'Taken' })).getAllByRole('link')).toHaveLength(1);
  });

  it('een afgehandelde taak zonder open taken blijft te raadplegen', async () => {
    bff.routes['GET /api/meldingen/M-1'] = ok({
      ...meldingInBehandeling,
      taken: meldingInBehandeling.taken.filter((t) => t.status === 'afgehandeld'),
    });
    await open('M-1');
    expect(await screen.findByText('Er zijn geen open taken bij deze melding.')).toBeDefined();
    fireEvent.click(screen.getByText('Afgehandelde taken (1)'));
    expect(screen.getByRole('link', { name: /Bekijk correctieverzoek/ }).getAttribute('href')).toContain(
      '#correctieverzoek-CV-1',
    );
  });

  it('een open taak bij een melding zonder toewijzing is van niemand', async () => {
    bff.routes['GET /api/meldingen/M-1'] = ok({
      ...meldingInBehandeling,
      taken: [{ id: 't', soort: 'overdracht', correctieverzoek: null, status: 'open', eigenaar: null }],
    });
    await open('M-1');

    expect(await takenrijen()).toEqual([['Overdracht', 'open', 'van niemand', '']]);
  });

  it('een mogelijke dubbele persoon staat bij de taken, met de weg naar Mijn taken en zonder iets van de kandidaat (R-006)', async () => {
    bff.routes['GET /api/meldingen/M-1'] = ok({
      ...meldingInBehandeling,
      taken: [
        { id: 't', soort: 'mogelijke dubbele persoon', correctieverzoek: null, status: 'open', eigenaar: 'C-15' },
      ],
    });
    await open('M-1');

    expect(await takenrijen()).toEqual([['Mogelijke dubbele persoon', 'open', 'van jou', 'Open in Mijn taken']]);
    const naam = 'Open in Mijn taken, Mogelijke dubbele persoon bij melding 2026-000001';
    expect(screen.getByRole('link', { name: naam }).getAttribute('href')).toBe('/taken#taak-t');
  });

  it('lukt /api/ik niet: van wie is onbekend, de rest van de zaak staat er', async () => {
    bff.routes['GET /api/ik'] = () => ({ status: 500 });
    await open('M-1');

    await waitFor(async () =>
      expect(await takenrijen()).toEqual([
        ['Overdracht', 'open', 'onbekend', ''],
        ['Correctieverzoek', 'open', 'onbekend', 'Bekijk correctieverzoek'],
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

  it('laat een verstreken onderzoekstermijn zien zolang het onderzoek nog open is', async () => {
    bff.routes['GET /api/meldingen/M-7'] = ok(onderzoekNogOpen);
    await open('M-7');
    expect(screen.getByText('verstreken, 7 dagen geleden')).toBeDefined();
    expect(within(screen.getByRole('region', { name: 'Zaakverloop' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('onderzoek na het einde van de termijn', async () => {
    await open('M-7');
    expect(screen.getByText('onderzoek uitgevoerd')).toBeDefined();
    expect(screen.queryByText(/dagen geleden/)).toBeNull();
    expect(waarde('Onderzoek uitgevoerd')).toBe('Uitgevoerd op 12 november 2026, na het einde van de termijn.');
  });

  it('zonder einddatum is niet te bepalen of het onderzoek op tijd was', async () => {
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
    expect(screen.getByRole('heading', { level: 1, name: 'Melding' })).toBeDefined();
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

  it('een ID met tekens die in een adres gecodeerd zijn: gecodeerd naar de API, en niet in de kop (R-051)', async () => {
    bff.routes['GET /api/meldingen/M%2010'] = ok({ ...nieuweMelding, id: 'M 10' });
    window.history.replaceState({}, '', '/meldingen/M%2010');
    render(<App />);

    await screen.findByRole('region', { name: 'Termijnen' });
    expect(screen.getByRole('heading', { level: 1, name: 'Melding 2026-000003' })).toBeDefined();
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

it('toont de bron en de aanleiding zonder extra zaakonderdelen te raadplegen', async () => {
  await open('M-1', '?peildatum=2026-11-16');
  expect(await screen.findByText('De inwoner vraagt een correctie op het verslag.')).toBeDefined();
  expect(screen.getByText('Peildatum 16 november 2026')).toBeDefined();
  const verloop = within(screen.getByRole('region', { name: 'Zaakverloop' }));
  fireEvent.click(verloop.getByText('Welke gebeurtenissen zie ik?'));
  expect(verloop.getByText(/eerste verstrekking/)).toBeDefined();
  expect(verloop.getByText(/laatste reactie per versie/)).toBeDefined();
  expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/')).map((v) => v.pad)).toEqual([
    '/api/meldingen/M-1?peildatum=2026-11-16',
    '/api/ik',
  ]);
});

it('AUD-020: toont de taak zonder de reden of besluitmomenten op te vragen', async () => {
  bff.routes['GET /api/meldingen/M-1'] = ok({
    ...meldingInBehandeling,
    taken: [
      {
        id: 'terug-1',
        soort: 'besluit teruggestuurd',
        status: 'open',
        eigenaar: consulentC15.id,
        correctieverzoek: null,
      },
    ],
  });
  await open('M-1');
  expect(await screen.findByText('Besluit teruggestuurd')).toBeDefined();
  expect(screen.getByRole('link', { name: 'Bekijk besluit' }).getAttribute('href')).toBe('/meldingen/M-1/besluit');
  expect(bff.verzoeken.some((v) => v.pad.includes('beschikking'))).toBe(false);
});
