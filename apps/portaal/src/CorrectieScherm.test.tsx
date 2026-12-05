import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';

// Eén correctieverzoek (`/meldingen/:id/correcties/:correctie`).

const bff = gebruikNepBff();

describe('mijn zaken (P3)', () => {
  beforeEach(() => bff.ingelogd());

  it('een correctieverzoek dat niet is overgenomen: de eigen tekst, de status en de volledige uitleg (GC-061)', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/correcties/CV-1');
    bff.routes['GET /api/portaal/meldingen/M-1/verslag/correcties/CV-1'] = () => ({
      status: 200,
      lichaam: {
        id: 'CV-1',
        melding: 'M-1',
        versie: 1,
        tekst: 'Die algemene voorziening past niet bij mij',
        ingediendOp: '2026-10-28T10:00:00.000Z',
        status: 'niet overgenomen',
        uitleg: 'Dit is een professionele afweging, geen feitelijke fout.',
        nieuweVersie: null,
      },
    });
    render(<App />);

    expect(await screen.findByRole('heading', { level: 1, name: 'Uw correctieverzoek' })).toBeTruthy();
    expect(screen.getByText('Die algemene voorziening past niet bij mij')).toBeTruthy();
    expect(screen.getByText('niet overgenomen, met uitleg')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Uitleg van de consulent' })).toBeTruthy();
    expect(screen.getByText('Dit is een professionele afweging, geen feitelijke fout.')).toBeTruthy();
  });

  it('een correctieverzoek dat niet van u is of niet bestaat: niet gevonden', async () => {
    window.history.replaceState({}, '', '/meldingen/M-1/correcties/CV-9');
    render(<App />);

    expect((await screen.findByRole('alert')).textContent).toBe('Dit correctieverzoek kunt u niet bekijken.');
  });
});
