import { screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * Wacht op de uitkomst van een handeling: de melding staat in een statusgebied, en de focus staat erop. De browser schuift
 * naar wat de focus krijgt, dus dan is ze ook in beeld (AUD-056).
 */
export async function uitkomstMetFocus(tekst: string | RegExp): Promise<HTMLElement> {
  const klopt = (gelezen: string) => (typeof tekst === 'string' ? gelezen.includes(tekst) : tekst.test(gelezen));
  const melding = await waitFor(() => {
    const gevonden = screen.queryAllByRole('status').find((s) => klopt(s.textContent));
    if (gevonden === undefined) throw new Error(`Geen melding met ${String(tekst)}`);
    return gevonden;
  });
  await waitFor(() => {
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.contains(melding)).toBe(true);
  });
  return melding;
}
