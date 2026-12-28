import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Schermkop } from './Schermkop';

afterEach(() => {
  document.title = '';
});

it('noemt het scherm in de kop en in het tabblad (WCAG 2.4.2)', () => {
  render(<Schermkop titel="Werkvoorraad" />);

  expect(screen.getByRole('heading', { level: 1, name: 'Werkvoorraad' })).toBeDefined();
  expect(document.title).toBe('Werkvoorraad · Werkplek');
});

it('zet op een scherm van één zaak het zaaknummer vooraan in het tabblad (R-051)', () => {
  render(<Schermkop titel="Documenten" bij="bij melding" zaaknummer="2026-000001" />);

  expect(screen.getByRole('heading', { level: 1, name: 'Documenten bij melding 2026-000001' })).toBeDefined();
  expect(document.title).toBe('2026-000001 · Documenten · Werkplek');
});

it('vult het nummer aan zodra de zaak er is', () => {
  const { rerender } = render(<Schermkop titel="Documenten" bij="bij melding" zaaknummer={undefined} />);

  expect(screen.getByRole('heading', { level: 1, name: 'Documenten' })).toBeDefined();
  expect(document.title).toBe('Documenten · Werkplek');

  rerender(<Schermkop titel="Documenten" bij="bij melding" zaaknummer="2026-000001" />);

  expect(document.title).toBe('2026-000001 · Documenten · Werkplek');
});

it('kan in de kop iets anders zeggen dan in het tabblad', () => {
  render(<Schermkop titel="Inloggen">Welkom in de werkplek</Schermkop>);

  expect(screen.getByRole('heading', { level: 1, name: 'Welkom in de werkplek' })).toBeDefined();
  expect(document.title).toBe('Inloggen · Werkplek');
});
