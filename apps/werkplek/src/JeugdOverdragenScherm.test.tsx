import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok, type Route } from './test/nep-bff';
import { jeugdteamleider, teamleider } from './voorbeelden/ik';
import { nietsOvergedragen, tweeOvergedragen } from './voorbeelden/jeugd-overdragen';
import { mijnJeugdteams } from './voorbeelden/mijn-jeugdteams';

// Werk overdragen bij Jeugd op `/jeugd/team/overdragen` (R-041 van jeugd, AUD-069): hetzelfde scherm als bij de Wmo
// (`OverdragenScherm.test.tsx`), met aanvragen in plaats van meldingen en de routes van Jeugd. Hier alleen wat verschilt.

const bff = gebruikNepBff();
const POST = 'POST /api/jeugd/teams/jeugd/overdragen';

async function vulIn(): Promise<HTMLElement> {
  render(<App />);
  const f = await screen.findByRole('form', { name: 'Werk overdragen' });
  const kies = (naam: string, waarde: string) =>
    fireEvent.change(within(f).getByRole('combobox', { name: naam }), { target: { value: waarde } });
  kies('Van consulent', 'J-1');
  kies('Naar consulent', 'J-2');
  kies('Reden', 'afwezig');
  return f;
}
const bevestig = (f: HTMLElement) => fireEvent.click(within(f).getByRole('button', { name: 'Overdragen' }));

beforeEach(() => {
  bff.ingelogd(jeugdteamleider);
  bff.routes['GET /api/jeugd/mijn-teams'] = ok(mijnJeugdteams);
  window.history.replaceState({}, '', '/jeugd/team/overdragen');
});

describe('werk overdragen bij Jeugd', () => {
  it('in de kop van Jeugd als huidig scherm, met het doel van Jeugd, en wat er met de aanvragen gebeurt', async () => {
    const f = await vulIn();

    const link = within(screen.getByRole('navigation', { name: 'Werkplek' })).getByRole('link', {
      name: 'Werk overdragen',
    });
    expect(link.getAttribute('href')).toBe('/jeugd/team/overdragen');
    expect(link.getAttribute('aria-current')).toBe('page');
    expect(screen.getByText('Doel: jeugd werk verdelen.')).toBeDefined();
    expect(
      within(f).getByText(
        'Alles van Jasmijn Synthetisch in Team Jeugd wat niet is afgerond, gaat over naar Jelle Synthetisch. De nieuwe ' +
          'consulent vindt elke aanvraag in de eigen werkvoorraad en pakt haar daar op; de termijn van het besluit loopt ' +
          'door. Komt de consulent terug, dan gaat het werk niet vanzelf terug.',
      ),
    ).toBeDefined();
  });

  it('één aanroep naar de route van Jeugd; daarna het aantal aanvragen, de nummers en de lijst van Jeugd', async () => {
    bff.routes[POST] = ok(tweeOvergedragen);
    bevestig(await vulIn());

    expect(
      await screen.findByText(
        '2 aanvragen van Jasmijn Synthetisch in Team Jeugd zijn overgedragen aan Jelle Synthetisch: 2026-000042 en 2026-000043.',
      ),
    ).toBeDefined();
    expect(screen.getByRole('link', { name: 'Naar de teamwerkvoorraad' }).getAttribute('href')).toBe('/jeugd/team');
    const post = bff.verzoeken.filter((v) => v.methode === 'POST');
    expect(post.map((v) => [v.pad, v.body])).toEqual([
      ['/api/jeugd/teams/jeugd/overdragen', { van: 'J-1', naar: 'J-2', reden: 'afwezig' }],
    ]);
    expect(post[0]?.headers.get('X-Werkplek')).toBe('1');
  });

  it.each<[string, Route, string]>([
    [
      'niets over te dragen',
      ok(nietsOvergedragen),
      'Er is niets overgedragen: Jasmijn Synthetisch heeft in Team Jeugd geen aanvragen die niet zijn afgerond.',
    ],
    ['zonder de rol (403)', () => ({ status: 403 }), 'Alleen een teamleider van Jeugd kan werk overdragen.'],
    [
      'een team-ID dat de API niet leest (400)',
      () => ({ status: 400, lichaam: { message: 'Ongeldig nummer' } }),
      'Er is niets overgedragen: de API kan dit team niet in het adres lezen, dus kan het werk van dit team niet in één ' +
        'keer over. Herverdeel de aanvragen een voor een op de teamwerkvoorraad.',
    ],
  ])('%s', async (_, route, tekst) => {
    bff.routes[POST] = route;
    bevestig(await vulIn());

    expect(await screen.findByText(tekst)).toBeDefined();
    await waitFor(() => expect(document.activeElement?.id).toBe('overdragen-uitkomst'));
  });

  it('niet zeker: kijk eerst in de teamwerkvoorraad van Jeugd', async () => {
    bff.routes[POST] = () => ({ status: 502 });
    bevestig(await vulIn());

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/bij wie de aanvragen nu liggen, voordat je het opnieuw probeert\.$/);
    expect(within(alert).getByRole('link').getAttribute('href')).toBe('/jeugd/team');
  });

  it('een teamleider van de Wmo heeft dit scherm niet, en de API wordt niets gevraagd', async () => {
    bff.ingelogd(teamleider);
    render(<App />);

    expect(await screen.findByText('Dit scherm is er niet voor jouw rol.')).toBeDefined();
    expect(bff.verzoeken.filter((v) => v.pad.startsWith('/api/'))).toHaveLength(0);
  });
});
