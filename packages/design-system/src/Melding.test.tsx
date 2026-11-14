import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Melding } from './Melding';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

describe('Melding', () => {
  it('zonder rol geen live-gebied', () => {
    render(<Melding soort="neutraal">Doel: onderzoek.</Melding>);

    expect(screen.getByText('Doel: onderzoek.').getAttribute('role')).toBeNull();
    expect(screen.getByText('Doel: onderzoek.').className).toContain('uitvoeringsplatform-melding--neutraal');
  });

  it('een fout als alert', () => {
    render(
      <Melding soort="fout" rol="alert">
        Niet gevonden.
      </Melding>,
    );

    expect(screen.getByRole('alert').textContent).toBe('Niet gevonden.');
  });
});
