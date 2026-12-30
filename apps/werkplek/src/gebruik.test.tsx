import { act, cleanup, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import type { Ik } from './bff/ik';
import { useGebruik } from './gebruik';
import { geweigerd, gebruikNepBff, ok } from './test/nep-bff';
import { beoordelingKlaar } from './voorbeelden/bijstandsbeoordeling';
import { consulent, inkomensconsulent } from './voorbeelden/ik';

// R-087: wat de werkplek telt en wat niet (GC-302). Dat de lijst zelf die van de API is, toetst `gebruiklijst.test.ts`.
const bff = gebruikNepBff();

const VASTGELEGD = 'POST /api/contactmomenten';
const kies = (naam: string) => fireEvent.click(screen.getByRole('radio', { name: naam }));
const typ = (label: RegExp, tekst: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value: tekst } });
const slaOp = () => fireEvent.click(screen.getByRole('button', { name: 'Contactmoment vastleggen' }));
const sluitScherm = () => fireEvent(window, new Event('pagehide'));

/** Opent het contactmoment, het kleinste formulier, en wacht tot het tellen loopt. */
async function open() {
  bff.ingelogd(consulent);
  window.history.replaceState({}, '', '/contactmoment');
  render(<App />);
  await screen.findByRole('button', { name: 'Contactmoment vastleggen' });
  if (bff.telt) await waitFor(() => expect(bff.geteld).toHaveLength(1));
}

const geopend = { soort: 'geopend', scherm: '/contactmoment' };
const begonnen = { soort: 'begonnen', formulier: 'contactmoment' };

describe('tellen of een formulier gebruikt wordt', () => {
  it('staat het uit, dan gaat er niets weg', async () => {
    await open();
    typ(/BSN/, '999990019');
    slaOp();
    sluitScherm();
    await act(() => Promise.resolve());
    expect(bff.geteld).toEqual([]);
  });

  it('GC-302: begonnen, tegengehouden door het scherm, en gestopt bij het laatste veld', async () => {
    bff.telt = true;
    await open();
    typ(/BSN/, '999990019');
    slaOp();
    kies('Telefoon');
    sluitScherm();

    expect(bff.verzoeken.filter((v) => v.methode === 'POST')).toEqual([]);
    expect(bff.geteld).toEqual([
      geopend,
      begonnen,
      { soort: 'tegengehouden', formulier: 'contactmoment', bij: 'niet compleet' },
      { soort: 'gestopt', formulier: 'contactmoment', bij: 'kanaal' },
    ]);
    // Wat iemand invulde, gaat nooit mee.
    expect(JSON.stringify(bff.geteld)).not.toContain('999990019');
  });

  it('telt de gemeente, dan staat dat bij de uitleg van het doel; anders niet', async () => {
    const uitleg = () => document.querySelector('.doelbalk')?.textContent;
    bff.telt = true;
    await open();
    await waitFor(() => expect(uitleg()).toContain('Je gemeente telt per week hoe vaak dit scherm wordt geopend'));
    cleanup();
    bff.telt = false;
    await open();
    await act(() => Promise.resolve());
    expect(uitleg()).not.toContain('Je gemeente telt');
  });

  it('een scherm dat niet meetelt, zegt ook niet dat er geteld wordt', async () => {
    bff.telt = true;
    const ik = { rollen: ['consulent', 'beheerder'] } as unknown as Ik;
    const { result, rerender } = renderHook(({ scherm }: { scherm?: string }) => useGebruik(ik, scherm), {
      initialProps: { scherm: '/taken' } as { scherm?: string },
    });
    await waitFor(() => expect(result.current).toBe(true));
    rerender({});
    expect(result.current).toBe(false);
  });

  it('alleen openen en weer sluiten is geen begin', async () => {
    bff.telt = true;
    await open();
    slaOp();
    sluitScherm();
    expect(bff.geteld).toEqual([geopend]);
  });

  it('opgeslagen sluit het af; wie daarna weer iets invult, begint opnieuw', async () => {
    bff.telt = true;
    bff.routes[VASTGELEGD] = ok({ id: 'C-1', vastgelegdOp: '2026-12-30T10:15:00Z' });
    await open();
    kies('Telefoon');
    kies('Algemene voorziening');
    slaOp();
    await waitFor(() => expect(bff.geteld).toHaveLength(3));
    sluitScherm();

    expect(bff.geteld).toEqual([geopend, begonnen, { soort: 'opgeslagen', formulier: 'contactmoment' }]);
  });

  it('annuleren en op hetzelfde scherm opnieuw beginnen zijn twee pogingen', async () => {
    bff.telt = true;
    bff.ingelogd(inkomensconsulent);
    bff.routes['GET /api/inkomen/aanvragen/IA-1/beoordeling'] = ok(beoordelingKlaar);
    window.history.replaceState({}, '', '/bijstand/aanvragen/IA-1/beoordeling');
    render(<App />);
    await waitFor(() => expect(bff.geteld).toHaveLength(1));
    for (const bedrag of ['1.300,00', '1.400,00']) {
      fireEvent.click(await screen.findByRole('button', { name: 'Inkomen verbeteren' }));
      const formulier = within(screen.getByRole('form', { name: 'Inkomen verbeteren' }));
      fireEvent.change(formulier.getByLabelText('Netto inkomen per maand, met vakantietoeslag'), {
        target: { value: bedrag },
      });
      fireEvent.click(formulier.getByRole('button', { name: 'Annuleren' }));
    }
    sluitScherm();

    const feit = { soort: 'begonnen', formulier: 'bijstandsfeit' };
    const gestopt = { soort: 'gestopt', formulier: 'bijstandsfeit', bij: 'bedrag' };
    expect(bff.geteld.slice(1)).toEqual([feit, gestopt, feit, gestopt]);
  });

  it.each([
    ['een vaste reden van de API', geweigerd(422, 'motivering te lang'), 'motivering te lang'],
    ['even bezet', () => ({ status: 503 }), 'even bezet'],
    ['een storing', () => ({ status: 500 }), 'storing'],
    ['geen toegang', () => ({ status: 403 }), 'anders'],
    ['een lange tekst', geweigerd(409, 'x'.repeat(101)), 'anders'],
  ])('opslaan geweigerd: %s', async (_wat, route, bij) => {
    bff.telt = true;
    bff.routes[VASTGELEGD] = route;
    await open();
    kies('Telefoon');
    kies('Algemene voorziening');
    slaOp();

    await waitFor(() => expect(bff.geteld.at(-1)).toEqual({ soort: 'tegengehouden', formulier: 'contactmoment', bij }));
  });

  it('hapert het tellen zelf, dan merkt het scherm niets', async () => {
    bff.telt = true;
    await open();
    const echt = globalThis.fetch;
    globalThis.fetch = (adres, init) =>
      adres === '/api/gebruik' ? Promise.reject(new TypeError('geen verbinding')) : echt(adres, init);
    kies('Telefoon');
    await act(() => Promise.resolve());
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('een beheerder telt niet: de werkplek vraagt het niet eens', async () => {
    bff.telt = true;
    bff.ingelogd({ ...consulent, rollen: ['beheerder'] });
    render(<App />);
    await screen.findByRole('heading', { level: 1 });
    await act(() => Promise.resolve());
    expect(bff.geteld).toEqual([]);
  });
});
