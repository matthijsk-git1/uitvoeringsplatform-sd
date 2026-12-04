import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Mededeling } from './Mededeling';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

describe('Mededeling', () => {
  it('zonder rol geen live-gebied', () => {
    render(<Mededeling soort="neutraal">Doel: onderzoek.</Mededeling>);

    expect(screen.getByText('Doel: onderzoek.').getAttribute('role')).toBeNull();
    expect(screen.getByText('Doel: onderzoek.').className).toContain('uitvoeringsplatform-mededeling--neutraal');
  });

  it('een fout als alert', () => {
    render(
      <Mededeling soort="fout" rol="alert">
        Niet gevonden.
      </Mededeling>,
    );

    expect(screen.getByRole('alert').textContent).toBe('Niet gevonden.');
  });
});
