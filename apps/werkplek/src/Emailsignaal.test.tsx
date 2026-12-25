import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff, ok } from './test/nep-bff';
import { jeugdteamleider, teamleider } from './voorbeelden/ik';
import { jeugdteams, jeugdteamsMetEmailsignaal } from './voorbeelden/jeugdteams';
import { mijnTeams } from './voorbeelden/mijn-teams';
import { metEmailsignaal, metVeelEmailsignalen, teamwerkvoorraad } from './voorbeelden/teamwerkvoorraad';

// Het signaal voor de teamleider over e-mail die na 48 uur nog niet weg is (R-021 en R-037; AUD-045): alleen nummers, zolang het speelt.
const bff = gebruikNepBff();

function openTeam(lijst: object) {
  bff.ingelogd(teamleider);
  bff.routes['GET /api/teamwerkvoorraad'] = ok(lijst);
  bff.routes['GET /api/mijn-teams'] = ok(mijnTeams);
  window.history.replaceState({}, '', '/team');
  render(<App />);
}

describe('het signaal over e-mail die niet verstuurd is', () => {
  it('boven de lijst staan het aantal, wat er gebeurt en de nummers, ook van een melding die niet in de lijst staat', async () => {
    openTeam(metEmailsignaal);

    const kop = await screen.findByText('Bij 2 meldingen is de e-mail na 48 uur nog niet verstuurd.');
    const signaal = kop.closest('.emailsignaal') as HTMLElement;
    expect(
      within(signaal)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['2026-000009', '2026-000001']);
    expect(signaal.textContent).toContain('Het systeem blijft het proberen');
    const tabel = await screen.findByRole('table', { name: /^Teamwerkvoorraad/ });
    expect(signaal.compareDocumentPosition(tabel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('bij een storing met veel zaken staan de nummers ingeklapt', async () => {
    openTeam(metVeelEmailsignalen);

    const knop = await screen.findByText('Toon de 12 meldingen');
    const details = knop.closest('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    fireEvent.click(knop);
    expect(details.querySelectorAll('li')).toHaveLength(12);
  });

  it('speelt er niets, dan staat er niets', async () => {
    openTeam(teamwerkvoorraad);

    await screen.findByRole('table', { name: /^Teamwerkvoorraad/ });
    expect(screen.queryByText(/nog niet verstuurd/)).toBeNull();
  });

  it('ook bij Jeugd, één signaal boven alle teams, en weg zodra de e-mail weg is', async () => {
    bff.ingelogd(jeugdteamleider);
    bff.routes['GET /api/jeugd/teams'] = ok(jeugdteamsMetEmailsignaal);
    window.history.replaceState({}, '', '/jeugd/team');
    const { unmount } = render(<App />);

    const kop = await screen.findByText('Bij 1 aanvraag is de e-mail na 48 uur nog niet verstuurd.');
    expect(within(kop.closest('.emailsignaal') as HTMLElement).getAllByRole('listitem')).toHaveLength(1);

    unmount();
    bff.routes['GET /api/jeugd/teams'] = ok(jeugdteams);
    render(<App />);
    await screen.findByRole('table', { name: /^Aanvragen van Team Jeugd/ });
    expect(screen.queryByText(/nog niet verstuurd/)).toBeNull();
  });
});
