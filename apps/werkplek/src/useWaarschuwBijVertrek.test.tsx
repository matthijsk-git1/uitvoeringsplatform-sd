import { cleanup, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, expect, it } from 'vitest';
import { useWaarschuwBijVertrek } from './useWaarschuwBijVertrek';

afterEach(cleanup);

const vraagt = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));

it('vraagt niets meer op het moment dat het scherm zegt dat het is opgeslagen', async () => {
  function Scherm() {
    const [opgeslagen, zetOpgeslagen] = useState(false);
    useWaarschuwBijVertrek(!opgeslagen);
    // Buiten een gebeurtenis van React om, zoals na een antwoord van de BFF.
    return (
      <button ref={(knop) => knop?.addEventListener('opslaan', () => zetOpgeslagen(true))}>
        {opgeslagen ? 'Opgeslagen' : 'Opslaan'}
      </button>
    );
  }
  const { getByRole } = render(<Scherm />);
  const knop = getByRole('button');
  expect(vraagt()).toBe(true);

  // Kijk zodra de tekst verandert, zonder te wachten op wat React daarna nog doet.
  const bijDeTekst = new Promise<boolean>((klaar) => {
    new MutationObserver(() => klaar(vraagt())).observe(knop, { childList: true, characterData: true, subtree: true });
  });
  const omgeving = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  omgeving.IS_REACT_ACT_ENVIRONMENT = false;
  knop.dispatchEvent(new Event('opslaan'));

  expect(await bijDeTekst).toBe(false);
  expect(knop.textContent).toBe('Opgeslagen');
  omgeving.IS_REACT_ACT_ENVIRONMENT = true;
});
