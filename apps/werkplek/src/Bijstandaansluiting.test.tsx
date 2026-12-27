import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { legeMaand, maart } from './voorbeelden/aansluiting';
import { uitkeringsadministrateur } from './voorbeelden/ik';

// De aansluiting met het financiële systeem (R-069 van inkomen, F4). Wat er in telt, toetst de API; hier wat het scherm toont en ophaalt.

const bff = gebruikNepBff();

const PAD = '/api/inkomen/betalingen/aansluiting';
const plat = (tekst: string | null | undefined) => (tekst ?? '').replace(/\s/g, ' ');
const open = () => {
  window.history.replaceState({}, '', '/bijstand/aansluiting');
  render(<App />);
};

beforeEach(() => {
  bff.ingelogd(uitkeringsadministrateur);
  bff.routes[`GET ${PAD}`] = ok(maart);
});

it('toont per dag en over de maand het aantal en het totaal, met terugboekingen apart', async () => {
  open();
  const tabel = await screen.findByRole('table', { name: 'Betalingen per dag in maart 2027' });
  const rijen = within(tabel)
    .getAllByRole('row')
    .slice(1)
    .map((rij) =>
      within(rij)
        .getAllByRole('cell')
        .map((cel) => plat(cel.textContent)),
    );
  expect(rijen[1]).toEqual([
    '2 maart 2027',
    'Vrijgegeven € 245,962 betalingen',
    'Aangenomen geen',
    'Uitgevoerd € 1.234,884 betalingen',
    'Teruggeboekt geen',
  ]);
  expect(rijen.at(-1)?.[0]).toBe('Hele maand');
  expect(rijen.at(-1)?.[4]).toBe('Teruggeboekt € 49,961 betaling');
});

it('zegt waar het verschil zit, en telt buiten het systeem betaald niet mee', async () => {
  open();
  const verschil = await screen.findByRole('table', { name: /^Vrijgegeven betalingen die nu niet/ });
  expect(
    within(verschil)
      .getAllByRole('row')
      .slice(1)
      .map((r) => plat(r.textContent)),
  ).toEqual([
    'onbekendBetalingen 1Totaal € 196,00',
    'geweigerdBetalingen 1Totaal € 49,96',
    'teruggeboektBetalingen 1Totaal € 49,96',
  ]);
  expect(plat(screen.getByText(/geen bewijs uit het financiële systeem/).textContent)).toMatch(
    /^1 betaling, samen € 49,96\./,
  );
});

it('gaat een maand terug en weer vooruit, en niet voorbij deze maand', async () => {
  open();
  await screen.findByRole('heading', { name: 'Per dag in maart 2027' });
  const volgende = () => screen.getByRole('button', { name: 'Volgende maand' });
  fireEvent.click(volgende());
  bff.routes[`GET ${PAD}`] = ok(legeMaand);
  fireEvent.click(screen.getByRole('button', { name: 'Vorige maand' }));
  await screen.findByRole('heading', { name: 'Per dag in februari 2027' });
  expect(screen.getByText(/er niets vrijgegeven, uitgevoerd of teruggeboekt/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Waar het verschil zit' })).toBeNull();
  bff.routes[`GET ${PAD}`] = ok(maart);
  fireEvent.click(volgende());
  await screen.findByRole('heading', { name: 'Per dag in maart 2027' });
  expect(bff.verzoeken.map((v) => v.pad).filter((pad) => pad.startsWith(PAD))).toEqual([
    PAD,
    `${PAD}?maand=2027-02`,
    `${PAD}?maand=2027-03`,
  ]);
});

it('is alles uitgevoerd, dan zegt het scherm dat', async () => {
  bff.routes[`GET ${PAD}`] = ok({ ...maart, verschil: [] });
  open();
  expect(await screen.findByText('Alles wat in maart 2027 is vrijgegeven, is uitgevoerd.')).toBeTruthy();
});

it('een storing geeft een melding', async () => {
  bff.routes[`GET ${PAD}`] = () => ({ status: 500 });
  open();
  expect((await screen.findByRole('alert')).textContent).toMatch(/kon niet worden opgehaald/);
});
