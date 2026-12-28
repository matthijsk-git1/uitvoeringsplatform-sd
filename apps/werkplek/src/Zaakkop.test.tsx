import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { kees } from './voorbeelden/client';
import { kopBekendgemaakt, kopBuitenDeRoute, kopInBehandeling, kopTeruggestuurd } from './voorbeelden/bijstandszaakkop';
import { bijstandszaakWachtOpStukken } from './voorbeelden/bijstandszaak';
import { kai, kaiGesloten, kaiZonderTermijn } from './voorbeelden/jeugdzaakkop';
import { beslistermijnLoopt, inOnderzoek, onderzoekUitgevoerd, zaakAfgerond } from './voorbeelden/zaakkop';
import { BijstandZaakkop, JeugdZaakkop, WmoZaakkop, type Zaakdeel } from './Zaakkop';

// De kop van een zaak (AUD-060, AUD-068; R-052 van wmo-melding, R-041 van jeugd): op elk scherm van een zaak hetzelfde.

const wmo = (zaakkop = inOnderzoek, deel: Zaakdeel = 'Verslag') =>
  render(
    <WmoZaakkop
      id="M-1"
      peildatum="2026-11-16"
      deel={deel}
      geenToegang={false}
      zaak={{ zaaknummer: '2026-000001', cliënt: kees, zaakkop }}
    />,
  );
const jeugd = (zaakkop = kai) =>
  render(<JeugdZaakkop id="JA-1" deel="Besluit" geenToegang={false} zaak={{ zaaknummer: '2026-000041', zaakkop }} />);
afterEach(cleanup);

const waarde = (begrip: string) =>
  screen.queryAllByRole('term').find((t) => t.textContent === begrip)?.nextElementSibling?.textContent;
const tabbladen = () =>
  within(screen.getByRole('navigation', { name: 'Onderdelen van de zaak' }))
    .getAllByRole('link')
    .map((l) => [l.textContent, l.getAttribute('href'), l.getAttribute('aria-current')]);

describe('de kop van een Wmo-zaak', () => {
  it('het nummer, het onderdeel, de cliënt, de status, de termijn, de peildatum en de tabbladen', () => {
    wmo();
    expect(screen.getByRole('heading', { level: 1, name: 'Melding 2026-000001, verslag' })).toBeDefined();
    expect(document.title).toBe('2026-000001 · Verslag · Werkplek');
    expect(screen.getByText('Cliënt: Kees de Hoop, geboren op 19 april 1967')).toBeDefined();
    expect(waarde('Status')).toBe('in behandeling');
    expect(waarde('Termijn')).toBe('ruim, nog 26 dagen');
    expect(screen.getByText('Peildatum 16 november 2026')).toBeDefined();
    expect(tabbladen()).toEqual([
      ['Overzicht', '/meldingen/M-1?peildatum=2026-11-16', null],
      ['Verslag', '/meldingen/M-1/verslag?peildatum=2026-11-16', 'page'],
      ['Documenten', '/meldingen/M-1/documenten?peildatum=2026-11-16', null],
      ['Besluit', '/meldingen/M-1/besluit?peildatum=2026-11-16', null],
    ]);
  });

  it.each([
    [beslistermijnLoopt, 'beslistermijn: let op, nog 9 dagen'],
    [onderzoekUitgevoerd, 'onderzoek uitgevoerd'],
    // Na het afronden loopt er niets meer, en is een termijn die niet te bepalen is geen nul dagen.
    [zaakAfgerond, undefined],
    [{ ...inOnderzoek, termijnstatus: null, resterendeDagen: null }, undefined],
  ])('de termijn zoals de API haar geeft: %j', (zaakkop, termijn) => {
    wmo(zaakkop);
    expect(waarde('Termijn')).toBe(termijn);
  });

  it('zolang de zaak laadt staan de tabbladen er al, zonder toegang niet', () => {
    const kop = (geenToegang: boolean) => (
      <WmoZaakkop id="M-1" peildatum={undefined} deel="Besluit" geenToegang={geenToegang} zaak={undefined} />
    );
    const { rerender } = render(kop(false));
    expect(screen.getByRole('heading', { level: 1, name: 'Melding, besluit' })).toBeDefined();
    expect(tabbladen()).toHaveLength(4);
    rerender(kop(true));
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.queryByRole('term')).toBeNull();
  });
});

describe('de kop van een aanvraag voor jeugdhulp', () => {
  it('het kind met de leeftijd en de ouder die aanvroeg, zonder geboortedatum, en de eigen tabbladen', () => {
    jeugd();
    expect(screen.getByRole('heading', { level: 1, name: 'Aanvraag 2026-000041, besluit' })).toBeDefined();
    expect(document.title).toBe('2026-000041 · Besluit · Werkplek');
    expect(screen.getByText('Kind: Kai Synthetisch, 10 jaar · aangevraagd door Olga Synthetisch')).toBeDefined();
    expect(waarde('Stand')).toBe('in behandeling');
    expect(waarde('Termijn')).toBe('beslistermijn: ruim, nog 46 dagen');
    expect(tabbladen()).toEqual([
      ['Overzicht', '/jeugd/aanvragen/JA-1', null],
      ['Beoordeling', '/jeugd/aanvragen/JA-1/beoordeling', null],
      ['Documenten', '/jeugd/aanvragen/JA-1/documenten', null],
      ['Besluit', '/jeugd/aanvragen/JA-1/besluit', 'page'],
    ]);
  });

  it.each([
    [kaiZonderTermijn, 'in behandeling'],
    [kaiGesloten, 'gesloten'],
  ])('na het besluit of het sluiten loopt er geen termijn: %j', (zaakkop, stand) => {
    jeugd(zaakkop);
    expect(waarde('Stand')).toBe(stand);
    expect(waarde('Termijn')).toBeUndefined();
  });

  it('een leeftijd die de bron niet geeft, staat er als onbekend', () => {
    jeugd({ ...kai, kind: { ...kai.kind, leeftijd: null } });
    expect(screen.getByText(/^Kind: Kai Synthetisch, leeftijd onbekend · /)).toBeDefined();
  });
});

describe('de kop van een aanvraag voor bijzondere bijstand', () => {
  const bijstand = (zaakkop = kopInBehandeling, deel: Zaakdeel = 'Beoordeling') =>
    render(<BijstandZaakkop id="IA-1" deel={deel} geenToegang={false} zaak={{ zaaknummer: '2027-000007', zaakkop }} />);
  const namen = () => tabbladen().map(([naam]) => naam);

  it('de inwoner zonder leeftijd, de stand, de termijn en de eigen tabbladen', () => {
    bijstand();
    expect(screen.getByRole('heading', { level: 1, name: 'Aanvraag 2027-000007, beoordeling' })).toBeDefined();
    expect(document.title).toBe('2027-000007 · Beoordeling · Werkplek');
    expect(screen.getByText('Inwoner: Nora Synthetisch')).toBeDefined();
    expect(waarde('Stand')).toBe('in behandeling');
    expect(waarde('Termijn')).toBe('let op, nog 14 dagen');
    expect(tabbladen()).toEqual([
      ['Overzicht', '/bijstand/aanvragen/IA-1', null],
      ['Beoordeling', '/bijstand/aanvragen/IA-1/beoordeling', 'page'],
      ['Berekening', '/bijstand/aanvragen/IA-1/berekening', null],
      ['Besluit', '/bijstand/aanvragen/IA-1/besluit', null],
      ['Betaling', '/bijstand/aanvragen/IA-1/betaling', null],
    ]);
  });

  it.each([
    ['het besluit is teruggestuurd', kopTeruggestuurd, 'besluit teruggestuurd', 'let op, nog 14 dagen'],
    ['het besluit is bekendgemaakt', kopBekendgemaakt, 'besluit bekendgemaakt', undefined],
    [
      'de gemeente wacht op stukken',
      { ...kopInBehandeling, beslissing: bijstandszaakWachtOpStukken.beslissing, termijn: null },
      'in behandeling',
      'staat stil, wacht op stukken',
    ],
  ])('R-061: %s', (_, zaakkop, stand, termijn) => {
    bijstand(zaakkop);
    expect(waarde('Stand')).toBe(stand);
    expect(waarde('Termijn')).toBe(termijn);
  });

  it('nog niet opgepakt, ook na een herverdeling: op elk tabblad behalve het overzicht waar je oppakt', () => {
    const zin = 'Je hebt deze aanvraag nog niet opgepakt.';
    bijstand({ ...kopBekendgemaakt, stand: 'toegewezen' }, 'Na het besluit');
    const melding = screen.getByText(zin).parentElement!;
    expect(within(melding).getByRole('link', { name: 'overzicht' }).getAttribute('href')).toBe(
      '/bijstand/aanvragen/IA-1',
    );
    cleanup();
    bijstand({ ...kopInBehandeling, stand: 'toegewezen' }, 'Overzicht');
    expect(screen.queryByText(zin)).toBeNull();
    cleanup();
    bijstand();
    expect(screen.queryByText(zin)).toBeNull();
  });

  it('R-062: buiten de route is er niets te berekenen of te besluiten, tenzij er al een besluit in de maak was', () => {
    bijstand(kopBuitenDeRoute);
    expect(namen()).toEqual(['Overzicht', 'Beoordeling']);
    cleanup();
    bijstand({ ...kopBuitenDeRoute, besluit: 'concept' });
    expect(namen()).toHaveLength(5);
  });
});
