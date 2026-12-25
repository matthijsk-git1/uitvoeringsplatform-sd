import { render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Schermkop } from './Schermkop';

afterEach(() => {
  document.title = '';
});

it('noemt het scherm in de kop en in het tabblad (WCAG 2.4.2)', () => {
  render(<Schermkop titel="Mijn zaken" />);

  expect(screen.getByRole('heading', { level: 1, name: 'Mijn zaken' })).toBeDefined();
  expect(document.title).toBe('Mijn zaken · Mijn Wmo');
});

it('noemt op een scherm van één zaak ook het zaaknummer in het tabblad (R-051)', () => {
  render(<Schermkop titel="Melding van 20 oktober 2026" zaaknummer="2026-000001" />);

  expect(document.title).toBe('Melding van 20 oktober 2026 · 2026-000001 · Mijn Wmo');
});

it('zet een naam wel in de kop en niet in het tabblad', () => {
  render(
    <Schermkop titel="Jeugdhulp" zaaknummer="2026-000041">
      Jeugdhulp voor Kyona
    </Schermkop>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Jeugdhulp voor Kyona' })).toBeDefined();
  expect(document.title).toBe('Jeugdhulp · 2026-000041 · Mijn Wmo');
});
