import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Veld } from './Veld';

// Op wat een gebruiker van een schermlezer ervan merkt: rol, naam en beschrijving.

afterEach(cleanup);

describe('Veld', () => {
  it('koppelt label en uitleg aan het invoerelement', () => {
    render(
      <Veld id="hulpvraag" label="Waar heeft u hulp bij nodig?" uitleg="In uw eigen woorden.">
        {(koppeling) => <textarea {...koppeling} />}
      </Veld>,
    );

    const vak = screen.getByRole('textbox', { name: 'Waar heeft u hulp bij nodig?' });
    expect(vak.getAttribute('aria-describedby')).toBe('hulpvraag-uitleg');
    expect(vak.getAttribute('aria-invalid')).toBeNull();
    expect(document.getElementById('hulpvraag-uitleg')?.textContent).toBe('In uw eigen woorden.');
  });

  it('met een fout: de fout in de beschrijving, na de uitleg, en aria-invalid', () => {
    render(
      <Veld id="hulpvraag" label="Hulpvraag" uitleg="In uw eigen woorden." fout="Vul uw hulpvraag in.">
        {(koppeling) => <textarea {...koppeling} />}
      </Veld>,
    );

    const vak = screen.getByRole('textbox', { name: 'Hulpvraag' });
    expect(vak.getAttribute('aria-describedby')).toBe('hulpvraag-uitleg hulpvraag-fout');
    expect(vak.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById('hulpvraag-fout')?.textContent).toBe('Vul uw hulpvraag in.');
  });

  it('een lege fout of uitleg telt niet: geen verwijzing naar een element dat er niet is', () => {
    render(
      <Veld id="plan" label="Kies uw plan" fout={null}>
        {(koppeling) => <input type="file" {...koppeling} />}
      </Veld>,
    );

    const veld = screen.getByLabelText('Kies uw plan');
    expect(veld.hasAttribute('aria-describedby')).toBe(false);
    expect(veld.hasAttribute('aria-invalid')).toBe(false);
  });

  it('houdt het zoekveld herkenbaar aan het label, met uitleg en een gekoppelde fout', () => {
    render(
      <Veld id="zoek" label="Meldingnummer" uitleg="Bijvoorbeeld M-4." fout="Controleer het nummer.">
        {(koppeling) => <input type="search" {...koppeling} />}
      </Veld>,
    );

    const zoekveld = screen.getByRole('searchbox', {
      name: 'Meldingnummer',
      description: 'Bijvoorbeeld M-4. Controleer het nummer.',
    });
    expect(zoekveld.getAttribute('aria-invalid')).toBe('true');
    zoekveld.focus();
    expect(document.activeElement).toBe(zoekveld);
  });

  it('de app kan het zoekveld uitschakelen zonder het label te verliezen', () => {
    render(
      <Veld id="zoek" label="Meldingnummer">
        {(koppeling) => <input type="search" {...koppeling} disabled />}
      </Veld>,
    );

    const zoekveld = screen.getByRole('searchbox', { name: 'Meldingnummer' });
    zoekveld.focus();
    expect(document.activeElement).not.toBe(zoekveld);
  });

  it('zonder label maakt de app het zelf, en krijgt het de uitleg mee', () => {
    render(
      <Veld id="instemming" uitleg="Alleen als u dat zelf aangeeft.">
        {({ 'aria-describedby': beschrijving }) => (
          <label>
            <input type="checkbox" aria-describedby={beschrijving} /> Berichten via dit portaal
          </label>
        )}
      </Veld>,
    );

    const vakje = screen.getByRole('checkbox', { name: 'Berichten via dit portaal' });
    expect(vakje.getAttribute('aria-describedby')).toBe('instemming-uitleg');
    expect(document.querySelectorAll('label')).toHaveLength(1);
  });
});
