import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Foutgrens } from './Foutgrens';

afterEach(cleanup);

function Kapot(): never {
  throw new Error('synthetische fout bij het tekenen');
}

describe('Foutgrens', () => {
  it('zonder fout: de inhoud', () => {
    render(<Foutgrens bijFout="Uitleg">Inhoud</Foutgrens>);

    expect(screen.getByText('Inhoud')).toBeDefined();
    expect(screen.queryByText('Uitleg')).toBeNull();
  });

  it('een fout tijdens het tekenen: de uitleg in plaats van een lege pagina', () => {
    const consolefout = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <Foutgrens bijFout={<p>Uitleg</p>}>
        <Kapot />
      </Foutgrens>,
    );

    expect(screen.getByText('Uitleg')).toBeDefined();
    expect(document.body.textContent).not.toContain('synthetische fout');
    consolefout.mockRestore();
  });
});
