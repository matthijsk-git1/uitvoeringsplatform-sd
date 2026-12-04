import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Keuzelijst } from './Keuzelijst';
import { Veld } from './Veld';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam, beschrijving en de keuzes.

afterEach(cleanup);

const opties = [
  { waarde: 'fatima', label: 'Fatima' },
  { waarde: 'daan', label: 'Daan' },
];

describe('Keuzelijst', () => {
  it('in een veld: het label is de naam, uitleg en fout beschrijven de lijst', () => {
    render(
      <Veld id="naar" label="Consulent" uitleg="De consulenten van het team." fout="Kies een consulent.">
        {(koppeling) => (
          <Keuzelijst koppeling={koppeling} leeg="Kies een consulent" opties={opties} gekozen="" onKies={vi.fn()} />
        )}
      </Veld>,
    );

    const lijst = screen.getByRole('combobox', { name: 'Consulent' });
    expect(lijst.getAttribute('aria-describedby')).toBe('naar-uitleg naar-fout');
    expect(lijst.getAttribute('aria-invalid')).toBe('true');
  });

  it('eerst de regel zonder waarde, dan de opties; niets gekozen tot de gebruiker kiest', () => {
    render(
      <Keuzelijst koppeling={{ id: 'reden' }} leeg="Kies een reden" opties={opties} gekozen="" onKies={vi.fn()} />,
    );

    const keuzes = screen.getAllByRole('option') as HTMLOptionElement[];
    expect(keuzes.map((k) => [k.value, k.textContent])).toEqual([
      ['', 'Kies een reden'],
      ['fatima', 'Fatima'],
      ['daan', 'Daan'],
    ]);
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('');
  });

  it('een keuze geeft de waarde door', () => {
    const onKies = vi.fn();
    render(<Keuzelijst koppeling={{ id: 'naar' }} leeg="Kies" opties={opties} gekozen="fatima" onKies={onKies} />);

    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('fatima');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'daan' } });
    expect(onKies).toHaveBeenCalledWith('daan');
  });
});
