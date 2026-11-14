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
