import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Opslagbalk, Schrijfindeling } from './Schrijfscherm';

afterEach(cleanup);

const balk = (opgeslagenOp: string | null, gewijzigd: boolean) =>
  render(
    <Opslagbalk opgeslagenOp={opgeslagenOp} gewijzigd={gewijzigd} uitkomst={<div role="status">Uitkomst</div>}>
      <button type="submit">Opslaan</button>
    </Opslagbalk>,
  );

describe('de balk onder een formulier (AUD-068)', () => {
  it('zegt wanneer je het laatst opsloeg, met de uitkomst en de knoppen erbij', () => {
    balk('2026-11-20T10:15:00.000Z', false);
    expect(screen.getByText(/^Opgeslagen op 20 november 2026/)).toBeDefined();
    expect(screen.getByRole('status').textContent).toBe('Uitkomst');
    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeDefined();
  });

  it.each([
    ['met wijzigingen', '2026-11-20T10:15:00.000Z', true, 'Je wijzigingen zijn nog niet opgeslagen.'],
    ['met wijzigingen, nooit opgeslagen', null, true, 'Je wijzigingen zijn nog niet opgeslagen.'],
    ['nooit opgeslagen', null, false, 'Nog niet opgeslagen.'],
  ])('%s: dat staat er', (_, opgeslagenOp, gewijzigd, tekst) => {
    balk(opgeslagenOp, gewijzigd);
    expect(screen.getByText(tekst)).toBeDefined();
    expect(screen.queryByText(/^Opgeslagen op/)).toBeNull();
  });
});

it('het werk staat vóór wat ernaast staat, ook voor een schermlezer', () => {
  const { container } = render(<Schrijfindeling ernaast={<p>Vaste delen</p>}>Formulier</Schrijfindeling>);
  expect(container.textContent).toBe('FormulierVaste delen');
});
