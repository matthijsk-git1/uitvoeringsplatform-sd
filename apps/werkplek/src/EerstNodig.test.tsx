import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { EerstNodig, type Punt } from './EerstNodig';

// Het blok "Eerst nodig" (AUD-060): wat tegenhoudt staat vooraan, en de soort staat er als woord.

afterEach(cleanup);

const punten: Punt[] = [
  { sleutel: 'a', soort: 'informatie', naam: 'kind wordt twaalf', tekst: 'Het kind wordt twaalf op 15 maart 2027.' },
  { sleutel: 'b', soort: 'aandacht', naam: 'correctieverzoek', tekst: 'De inwoner vraagt een correctie.' },
  {
    sleutel: 'c',
    soort: 'houdt tegen',
    houdt: 'de toewijzing',
    naam: 'toewijzing afgekeurd',
    tekst: 'De aanbieder keurde het bericht af.',
    actie: <button type="button">Opnieuw versturen</button>,
  },
  { sleutel: 'd', soort: 'aandacht', naam: 'overdracht', tekst: 'De teamleider gaf je deze melding.' },
];

it('eerst wat tegenhoudt, dan aandacht, dan informatie; binnen een soort de volgorde van de API', () => {
  render(<EerstNodig punten={punten} />);
  const regels = within(screen.getByRole('region', { name: 'Eerst nodig' })).getAllByRole('listitem');
  expect(regels.map((r) => r.querySelector('strong')?.textContent)).toEqual([
    'Houdt de toewijzing tegen: toewijzing afgekeurd.',
    'Aandacht: correctieverzoek.',
    'Aandacht: overdracht.',
    'Informatie: kind wordt twaalf.',
  ]);
  expect(regels.map((r) => within(r).queryByRole('button')?.textContent)).toEqual([
    'Opnieuw versturen',
    undefined,
    undefined,
    undefined,
  ]);
});

it('het pictogram is versiering: een schermlezer leest alleen het woord', () => {
  const { container } = render(<EerstNodig punten={punten} />);
  const pictogrammen = [...container.querySelectorAll('svg')];
  expect(pictogrammen).toHaveLength(4);
  expect(pictogrammen.every((p) => p.getAttribute('aria-hidden') === 'true')).toBe(true);
});

it('is er niets nodig, dan staat het blok er niet', () => {
  const { container } = render(<EerstNodig punten={[]} />);
  expect(container.innerHTML).toBe('');
});
