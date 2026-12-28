import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Tabel } from './Tabel';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

describe('Tabel', () => {
  const kolommen = [{ kop: 'Melding' }, { kop: 'Status' }, { kop: 'Actie', verborgen: true }];
  const rijen = [
    { sleutel: 'M-3', cellen: ['M-3', 'nieuw', <button key="knop">Oppakken</button>] },
    { sleutel: 'M-1', cellen: ['M-1', 'in behandeling', null] },
  ];

  it('heeft het bijschrift als naam, kolomkoppen en gewone cellen', () => {
    render(<Tabel bijschrift="Werkvoorraad" kolommen={kolommen} rijen={rijen} />);

    const tabel = screen.getByRole('table', { name: 'Werkvoorraad' });
    expect(tabel.className).toBe('uitvoeringsplatform-tabel');
    const koppen = within(tabel).getAllByRole('columnheader');
    expect(koppen.map((k) => k.textContent)).toEqual(['Melding', 'Status', 'Actie']);
    expect(koppen.every((k) => k.getAttribute('scope') === 'col')).toBe(true);
    const [, eerste] = within(tabel).getAllByRole('row');
    expect(
      within(eerste as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['M-3', 'nieuw', 'Oppakken']);
  });

  it('een verborgen kop of bijschrift blijft de naam voor een schermlezer', () => {
    render(<Tabel bijschrift="Taken bij deze melding" bijschriftVerborgen kolommen={kolommen} rijen={rijen} />);

    expect(screen.getByRole('table', { name: 'Taken bij deze melding' })).toBeDefined();
    expect(screen.getByText('Actie').className).toBe('uitvoeringsplatform-verborgen');
    expect(screen.getByText('Taken bij deze melding').className).toBe('uitvoeringsplatform-verborgen');
  });

  it.each(['standaard', 'overzicht'] as const)('een kolom die heel blijft, breekt niet af (%s)', (variant) => {
    const metNummer = [{ kop: 'Melding', heel: true }, ...kolommen.slice(1)];
    render(<Tabel bijschrift="Werkvoorraad" variant={variant} kolommen={metNummer} rijen={rijen} />);

    const cellen = within(screen.getAllByRole('row')[1] as HTMLElement).getAllByRole('cell');
    expect(cellen.map((c) => c.classList.contains('uitvoeringsplatform-tabel__heel'))).toEqual([true, false, false]);
  });

  it('een rij met iets eronder: één cel over alle kolommen, direct na die rij', () => {
    const metFormulier = [
      {
        sleutel: 'M-3',
        cellen: ['M-3', 'nieuw', null],
        onder: <form aria-label="Melding M-3 toewijzen">Formulier</form>,
      },
      { sleutel: 'M-1', cellen: ['M-1', 'in behandeling', null] },
    ];
    render(<Tabel bijschrift="Werkvoorraad" kolommen={kolommen} rijen={metFormulier} />);

    const [, eerste, onder, tweede] = within(screen.getByRole('table')).getAllByRole('row') as HTMLElement[];
    expect(within(eerste as HTMLElement).getAllByRole('cell')).toHaveLength(3);
    const cellen = within(onder as HTMLElement).getAllByRole('cell');
    expect(cellen).toHaveLength(1);
    expect(cellen[0]?.getAttribute('colspan')).toBe('3');
    expect(within(onder as HTMLElement).getByRole('form', { name: 'Melding M-3 toewijzen' })).toBeDefined();
    expect(within(tweede as HTMLElement).getAllByRole('cell')[0]?.textContent).toBe('M-1');
  });
});

describe('Tabel als overzicht', () => {
  const kolommen = [
    { kop: 'Nummer', smal: 'vrij' },
    { kop: 'Signaal', smal: 'accent' },
    { kop: 'Datum binnenkomst', labelSmal: 'Binnen op' },
    { kop: 'Team' },
    { kop: 'Status', smal: 'vrij' },
    { kop: 'Actie', verborgen: true, smal: 'acties' },
  ] as const;

  it.each([5, 64])('behoudt de volgorde en alle nummers bij %i rijen', (aantal) => {
    const nummers = Array.from({ length: aantal }, (_, i) => `M-${'0'.repeat(48)}${i + 1}`);
    const rijen = nummers.map((nummer) => ({
      sleutel: nummer,
      cellen: [
        <a key="link" href={`#${nummer}`}>
          {nummer}
        </a>,
        'Vandaag',
        '16 november 2026',
        'West',
        'Nieuw',
        null,
      ],
    }));
    render(<Tabel variant="overzicht" bijschrift="Meldingen" bijschriftVerborgen kolommen={kolommen} rijen={rijen} />);

    const tabel = within(screen.getByRole('table', { name: 'Meldingen' }));
    expect(tabel.getAllByRole('row')).toHaveLength(aantal + 1);
    expect(tabel.getAllByRole('link').map((link) => link.textContent)).toEqual(nummers);
    expect(tabel.getAllByRole('columnheader').map((kop) => kop.textContent)).toEqual(kolommen.map((k) => k.kop));
    const eerste = tabel.getAllByRole('row')[1] as HTMLElement;
    const cellen = within(eerste).getAllByRole('cell');
    expect(cellen).toHaveLength(kolommen.length);
    expect(cellen[1]?.className).toContain('accent');
    expect(cellen[5]?.textContent).toBe('');
    expect(within(eerste).getByText('Binnen op').getAttribute('aria-hidden')).toBe('true');
    expect(within(eerste).getByText('Team').getAttribute('aria-hidden')).toBe('true');
    expect(within(eerste).getByRole('cell', { name: '16 november 2026' })).toBeDefined();
    expect(within(eerste).getByRole('cell', { name: 'West' })).toBeDefined();
  });

  it('houdt meerdere acties en het formulier direct bij hun rij', () => {
    const rijen = [
      {
        sleutel: 'M-2',
        cellen: [
          'M-2',
          'Vandaag',
          '16 november 2026',
          'West',
          'Nieuw',
          [<button key="eerste">Oppakken</button>, <button key="tweede">Toewijzen</button>],
        ],
        onder: (
          <form aria-label="M-2 toewijzen">
            <label>
              Medewerker
              <input />
            </label>
          </form>
        ),
      },
      { sleutel: 'M-1', cellen: ['M-1', 'Ruim', '15 november 2026', 'West', 'In behandeling', null] },
    ];
    render(<Tabel variant="overzicht" bijschrift="Meldingen" kolommen={kolommen} rijen={rijen} />);

    const rijenInBeeld = screen.getAllByRole('row');
    const acties = screen.getByRole('cell', { name: 'Oppakken Toewijzen' });
    expect(acties.closest('tr')).toBe(rijenInBeeld[1]);
    expect(
      within(acties)
        .getAllByRole('button')
        .map((knop) => knop.textContent),
    ).toEqual(['Oppakken', 'Toewijzen']);
    const formulier = screen.getByRole('form', { name: 'M-2 toewijzen' });
    expect(formulier.closest('tr')).toBe(rijenInBeeld[2]);
    expect(formulier.closest('td')?.colSpan).toBe(kolommen.length);
    expect(screen.getByRole('cell', { name: 'M-1' }).closest('tr')).toBe(rijenInBeeld[3]);
  });
});
