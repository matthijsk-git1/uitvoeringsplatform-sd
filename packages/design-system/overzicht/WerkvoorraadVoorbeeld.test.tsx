import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { WerkvoorraadVoorbeeld } from './WerkvoorraadVoorbeeld';

afterEach(cleanup);

function nummers() {
  const tabel = screen.getByRole('table', { name: 'Toegewezen meldingen' });
  return within(tabel)
    .getAllByRole('link')
    .map((link) => link.textContent);
}

describe('Werkvoorraad in het bouwstenenoverzicht', () => {
  it('filtert op het gegeven signaal en herstelt de volgorde, ook voor het uitgevoerde onderzoek', () => {
    render(<WerkvoorraadVoorbeeld />);
    const alle = ['M-2', 'M-4', 'M-3', 'M-1', 'M-8'];
    expect(nummers()).toEqual(alle);
    for (const [naam, nummer] of [
      ['Vandaag', 'M-4'],
      ['Verstreken', 'M-2'],
      ['Let op', 'M-3'],
    ] as const) {
      fireEvent.click(screen.getByRole('radio', { name: naam }));
      expect(nummers()).toEqual([nummer]);
      expect(screen.getByRole('status').textContent).toContain(naam);
    }
    fireEvent.click(screen.getByRole('radio', { name: 'Alle meldingen' }));
    expect(nummers()).toEqual(alle);
  });

  it('houdt de volgorde en termijnkeuzes bij een lange lijst met fictieve nummers', () => {
    render(<WerkvoorraadVoorbeeld groot />);
    const alle = nummers();
    expect(alle).toHaveLength(64);
    expect(new Set(alle).size).toBe(64);
    expect(alle.slice(0, 3)).toEqual(['M-2', 'M-4', 'M-3']);
    expect(alle.slice(-2)).toEqual(['M-550', 'M-8']);
    fireEvent.click(screen.getByRole('radio', { name: 'Vandaag' }));
    expect(nummers()).toEqual(['M-4']);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'M-550' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
    expect(nummers()).toEqual(['M-550']);
    fireEvent.click(screen.getByRole('button', { name: 'Terug naar Vandaag' }));
    expect(nummers()).toEqual(['M-4']);
    fireEvent.click(screen.getByRole('radio', { name: 'Alle meldingen' }));
    expect(nummers()).toEqual(alle);
  });

  it('wisselt het thema op dezelfde bouwstenen zonder de termijnkeuze te verliezen', () => {
    const { container } = render(<WerkvoorraadVoorbeeld />);
    const variant = '.uitvoeringsplatform-thema.uitvoeringsplatform-variant-a';
    const tabel = screen.getByRole('table');
    expect(container.querySelector(variant)?.contains(tabel)).toBe(true);
    fireEvent.click(screen.getByRole('radio', { name: 'Vandaag' }));
    fireEvent.click(screen.getByRole('button', { name: 'Huidig thema' }));
    expect(container.querySelector(variant)).toBeNull();
    expect(screen.getByRole('button', { name: 'Huidig thema', pressed: true })).toBeDefined();
    expect(nummers()).toEqual(['M-4']);
    fireEvent.click(screen.getByRole('button', { name: 'Variant A' }));
    expect(container.querySelector(variant)?.contains(tabel)).toBe(true);
    expect(screen.getByRole('radio', { name: 'Vandaag', checked: true })).toBeDefined();
    expect(nummers()).toEqual(['M-4']);
  });

  it('houdt de link naar de toelichting apart van het lokaal uitproberen van Oppakken', () => {
    render(<WerkvoorraadVoorbeeld />);
    fireEvent.click(screen.getByRole('radio', { name: 'Vandaag' }));
    const link = screen.getByRole<HTMLAnchorElement>('link', { name: 'M-4' });
    expect(document.getElementById(link.hash.slice(1))?.textContent).toContain('16 november 2026');
    const oppakken = screen.getByRole('button', { name: 'Oppakken melding M-4' });
    oppakken.focus();
    fireEvent.click(oppakken);
    expect(document.activeElement).toBe(oppakken);
    expect(screen.getByRole('cell', { name: 'In behandeling' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Herstel melding M-4' }));
    expect(screen.getByRole('cell', { name: 'Nieuw' })).toBeDefined();
  });

  it('zoekt alleen op nummer binnen de termijnkeuze en bewaart de zoekopdracht bij een themawissel', () => {
    render(<WerkvoorraadVoorbeeld />);
    const veld = screen.getByRole<HTMLInputElement>('searchbox', { name: 'Zoek op meldingnummer' });
    fireEvent.change(veld, { target: { value: ' m 4 ' } });
    expect(nummers()).toEqual(['M-4']);
    fireEvent.click(screen.getByRole('button', { name: 'Huidig thema' }));
    expect(veld.value).toBe(' m 4 ');
    expect(nummers()).toEqual(['M-4']);
    fireEvent.change(veld, { target: { value: 'nieuw' } });
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Geen meldingen gevonden');
    expect(screen.queryByRole('button', { name: 'Zoek in alle meldingen' })).toBeNull();
  });

  it('zoekt pas na een bewuste keuze in alle meldingen en keert zonder zoektekst terug', () => {
    render(<WerkvoorraadVoorbeeld />);
    fireEvent.click(screen.getByRole('radio', { name: 'Vandaag' }));
    const veld = screen.getByRole<HTMLInputElement>('searchbox');
    fireEvent.change(veld, { target: { value: 'M-8' } });
    expect(screen.queryByRole('table')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Zoek in alle meldingen' }));
    expect(nummers()).toEqual(['M-8']);
    expect(document.activeElement).toBe(veld);
    fireEvent.click(screen.getByRole('button', { name: 'Terug naar Vandaag' }));
    expect(screen.getByRole('radio', { name: 'Vandaag', checked: true })).toBeDefined();
    expect(veld.value).toBe('');
    expect(document.activeElement).toBe(veld);
    expect(nummers()).toEqual(['M-4']);
  });

  it('wist filters met behoud van de opgepakte melding en brengt de focus terug naar zoeken', () => {
    render(<WerkvoorraadVoorbeeld />);
    fireEvent.click(screen.getByRole('radio', { name: 'Let op' }));
    const veld = screen.getByRole<HTMLInputElement>('searchbox');
    fireEvent.change(veld, { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Oppakken melding M-3' }));
    fireEvent.click(screen.getByRole('button', { name: 'Alles wissen' }));
    expect(document.activeElement).toBe(veld);
    expect(veld.value).toBe('');
    expect(nummers()).toEqual(['M-2', 'M-4', 'M-3', 'M-1', 'M-8']);
    expect(screen.getByRole('button', { name: 'Herstel melding M-3' })).toBeDefined();
  });
});
