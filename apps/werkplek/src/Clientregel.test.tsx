import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Cliëntregel } from './Clientregel';
import { kees, onbekend } from './voorbeelden/client';

it.each([
  [kees, 'Cliënt: Kees de Hoop, geboren op 19 april 1967'],
  [onbekend, 'Cliënt: naam onbekend, geboortedatum onbekend'],
])('van wie de zaak is, ook als de gemeente het niet weet (R-052): %o', (cliënt, tekst) => {
  render(<Cliëntregel cliënt={cliënt} />);
  expect(screen.getByText(tekst)).toBeDefined();
});
