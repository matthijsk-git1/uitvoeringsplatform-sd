import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Keuzegroep } from './Keuzegroep';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

const opties = [
  { waarde: 'telefoon', label: 'Telefoon' },
  { waarde: 'balie', label: 'Balie' },
];

describe('Keuzegroep', () => {
  it('een groep met een naam, een keuzerondje per optie (fieldset en legend), en de uitleg als beschrijving', () => {
    render(
      <Keuzegroep
        id="kanaal"
        legenda="Kanaal"
        uitleg="Hoe kwam de vraag binnen?"
        opties={opties}
        gekozen="balie"
        onKies={() => {}}
      />,
    );

    const groep = screen.getByRole('group', { name: 'Kanaal' });
    expect(groep.getAttribute('aria-describedby')).toBe('kanaal-uitleg');
    expect(document.getElementById('kanaal-uitleg')?.textContent).toBe('Hoe kwam de vraag binnen?');
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).checked)).toEqual([false, true]);
    expect(screen.getByRole('radio', { name: 'Telefoon' }).getAttribute('name')).toBe('kanaal');
  });

  it('met een fout: de fout in de beschrijving, na de uitleg', () => {
    render(
      <Keuzegroep
        id="kanaal"
        legenda="Kanaal"
        uitleg="Uitleg."
        fout="Kies het kanaal."
        opties={opties}
        gekozen={undefined}
        onKies={() => {}}
      />,
    );

    expect(screen.getByRole('group', { name: 'Kanaal' }).getAttribute('aria-describedby')).toBe(
      'kanaal-uitleg kanaal-fout',
    );
    expect(document.getElementById('kanaal-fout')?.textContent).toBe('Kies het kanaal.');
  });

  it('zonder uitleg en fout geen beschrijving; een keuze geeft de waarde door', () => {
    const onKies = vi.fn();
    render(<Keuzegroep id="kanaal" legenda="Kanaal" opties={opties} gekozen={undefined} onKies={onKies} />);

    expect(screen.getByRole('group', { name: 'Kanaal' }).hasAttribute('aria-describedby')).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'Telefoon' }));
    expect(onKies).toHaveBeenCalledWith('telefoon');
  });
});
