import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './App';
import { gebruikNepBff } from './test/nep-bff';
import {
  raadplegingen,
  raadplegingenBijEenMeldingNamens,
  raadplegingenBijTweeMeldingen,
  raadplegingenMetBesluit,
  raadplegingenMetBijstand,
  raadplegingenMetJeugdhulp,
  raadplegingenMetVerstrekking,
} from './voorbeelden/raadplegingen';

// Wie zag mijn gegevens (`/raadplegingen`, R-024, ADR-0036): per dag de rol, bekeken of vastgelegd, het aantal en het
// doel; geen naam, ID of tijdstip. De API beslist wat er staat (WZ3 tot en met WZ7, WZ10); het scherm toont het.

const bff = gebruikNepBff();
const LIJST = 'GET /api/portaal/raadplegingen';

function opRaadplegingen() {
  window.history.replaceState({}, '', '/raadplegingen');
  render(<App />);
}

/** De kaarten: elk met een datum als kop en daarin de regels van die dag. */
const dagen = (lijst: HTMLElement) =>
  within(lijst)
    .getAllByRole('listitem')
    .filter((regel) => within(regel).queryByRole('heading', { level: 2 }) !== null);

describe('wie zag mijn gegevens (P5, R-024)', () => {
  beforeEach(() => bff.ingelogd());

  it('per dag de datum, de rol, wat er gebeurde met het aantal keer, het doel en de melding (WZ1, WZ2, WZ9)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingen });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    const regels = dagen(lijst);
    expect(regels).toHaveLength(raadplegingen.length);

    const eerste = regels[0] as HTMLElement;
    expect(within(eerste).getByRole('heading', { level: 2, name: '18 november 2026' })).toBeTruthy();
    expect(eerste.textContent).toContain('Consulent Wmo');
    expect(eerste.textContent).toContain('Bekeken, 2 keer');
    expect(eerste.textContent).toContain('het onderzoek naar uw situatie');
    expect(eerste.textContent).toContain('Bij uw melding van 20 oktober 2026');

    // Een regel zonder melding (koppelen) heeft geen "Bij".
    const laatste = regels.at(-1) as HTMLElement;
    expect(laatste.textContent).toContain('Automatisch');
    expect(laatste.textContent).toContain('Vastgelegd, 1 keer');
    expect(laatste.textContent).not.toContain('uw melding van');
    expect(bff.verzoeken.filter((v) => v.pad === '/api/portaal/raadplegingen')).toHaveLength(1);
  });

  it('bij een melding namens: de persoon die namens u meldde, zonder naam (WZ10)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenBijEenMeldingNamens });
    opRaadplegingen();

    expect(await screen.findByText('De persoon die namens u meldde')).toBeTruthy();
    expect(screen.getByText('Waarvoor: een melding namens u doen')).toBeTruthy();
  });

  it('na een besluit: wie het controleerde en wie het nam, in gewone taal en zonder naam (R-029, R-030)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenMetBesluit });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    expect(within(lijst).getByText('Medewerker die het besluit neemt')).toBeTruthy();
    expect(within(lijst).getByText('Medewerker die het besluit controleert')).toBeTruthy();
    expect(within(lijst).getByText(/het besluit op uw aanvraag nemen/)).toBeTruthy();
    expect(within(lijst).getByText(/het besluit op uw aanvraag controleren/)).toBeTruthy();
  });

  it('GC-170: de verstrekking aan de aanbieder: automatisch, met de naam van de aanbieder en het doel (R-031)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenMetVerstrekking });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    const [eersteDag] = dagen(lijst);
    if (eersteDag === undefined) throw new Error('Geen dag in de lijst');
    // Drie raadplegingen op één dag: de datum staat er één keer boven (AUD-063).
    expect(within(lijst).getAllByRole('heading', { level: 2, name: '24 november 2026' })).toHaveLength(1);
    const [eerste, tweede, derde, ...rest] = within(eersteDag).getAllByRole('listitem');
    if (eerste === undefined || tweede === undefined) throw new Error('Geen twee regels op de eerste dag');
    expect(derde).toBeDefined();
    expect(rest).toEqual([]);
    expect(within(eerste).getByText('Automatisch')).toBeTruthy();
    expect(within(eerste).getByText('Verstrekt aan Aanbieder Vlietdorp (synthetisch), 1 keer')).toBeTruthy();
    expect(within(eerste).getByText(/aan de zorgaanbieder geven die de voorziening levert/)).toBeTruthy();
    // De toewijzing vastleggen noemt de aanbieder niet.
    expect(within(tweede).getByText('Vastgelegd, 1 keer')).toBeTruthy();
  });

  it('meer dan één melding: kiezen voor welke, zonder de lijst opnieuw op te halen (AUD-063)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenBijTweeMeldingen });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    expect(dagen(lijst)).toHaveLength(4);
    const keuze = screen.getByRole('combobox', { name: 'Toon' });
    expect(
      within(keuze)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Alles', 'Alleen uw melding van 7 november 2026', 'Alleen uw melding van 20 oktober 2026']);

    fireEvent.change(keuze, { target: { value: 'uw melding van 7 november 2026' } });
    const over = dagen(screen.getByRole('list', { name: 'Wie uw gegevens zag' }));
    expect(over).toHaveLength(1);
    expect(over[0]?.textContent).toContain('Bij uw melding van 7 november 2026');
    expect(over[0]?.textContent).not.toContain('20 oktober');
    expect(bff.verzoeken.filter((v) => v.pad === '/api/portaal/raadplegingen')).toHaveLength(1);

    fireEvent.change(keuze, { target: { value: '' } });
    expect(dagen(screen.getByRole('list', { name: 'Wie uw gegevens zag' }))).toHaveLength(4);
  });

  it('V-I36: bijzondere bijstand staat in dezelfde lijst, met de aanvraag erbij en te kiezen (R-072 van inkomen)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenMetBijstand });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    const [eersteDag] = dagen(lijst);
    expect(eersteDag?.textContent).toContain('Medewerker die de betaling regelt');
    expect(eersteDag?.textContent).toContain('Bij uw aanvraag voor bijzondere bijstand van 8 februari 2027');
    expect(eersteDag?.textContent).not.toContain('uw melding van');
    expect(within(lijst).getByText('Consulent bijzondere bijstand')).toBeTruthy();
    expect(within(lijst).getByText('Medewerker die het besluit neemt')).toBeTruthy();

    const keuze = screen.getByRole('combobox', { name: 'Toon' });
    const opties = within(keuze).getAllByRole<HTMLOptionElement>('option');
    expect(opties.map((o) => o.textContent)).toEqual([
      'Alles',
      'Alleen uw aanvraag voor bijzondere bijstand van 8 februari 2027',
      'Alleen uw melding van 20 oktober 2026',
    ]);
    fireEvent.change(keuze, { target: { value: opties[1]?.value } });
    const over = screen.getByRole('list', { name: 'Wie uw gegevens zag' });
    expect(dagen(over)).toHaveLength(5);
    expect(over.textContent).toContain('een aanvraag voor bijzondere bijstand invoeren die op papier binnenkwam');
    expect(over.textContent).not.toContain('Consulent Wmo');
  });

  it('V-J26: jeugdhulp staat in dezelfde lijst, met de voornaam van het kind en de dag van de aanvraag (R-039 van jeugd)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingenMetJeugdhulp });
    opRaadplegingen();

    const lijst = await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    const [eersteDag] = dagen(lijst);
    expect(eersteDag?.textContent).toContain('Verstrekt aan Aanbieder Vlietdorp (synthetisch), 1 keer');
    expect(eersteDag?.textContent).toContain('Medewerker die het besluit neemt');
    expect(eersteDag?.textContent).toContain('Bij uw aanvraag jeugdhulp voor Kyona van 8 februari 2027');
    expect(eersteDag?.textContent).not.toContain('uw melding van');
    expect(within(lijst).getByText('Consulent jeugdhulp')).toBeTruthy();

    const keuze = screen.getByRole('combobox', { name: 'Toon' });
    expect(
      within(keuze)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual([
      'Alles',
      'Alleen uw aanvraag jeugdhulp voor Kyona van 8 februari 2027',
      'Alleen uw melding van 20 oktober 2026',
    ]);
  });

  it('één melding: dan is er niets te kiezen', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingen });
    opRaadplegingen();
    await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    expect(screen.queryByRole('combobox')).toBeNull();
  });

  it('wat er niet staat: namen, de eigen handelingen en de reservekopieën (WZ1, WZ5, WZ7)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: raadplegingen });
    opRaadplegingen();

    await screen.findByRole('list', { name: 'Wie uw gegevens zag' });
    expect(screen.getByText(/Namen van medewerkers staan hier niet\./)).toBeTruthy();
    expect(screen.getByText(/Wat u zelf in het portaal deed, staat hier ook niet\./)).toBeTruthy();
    expect(
      screen.getByText('De gemeente maakt reservekopieën van alle gegevens; die staan ook niet in deze lijst.'),
    ).toBeTruthy();
    expect(screen.getByText('Klopt er iets niet? Neem contact op met de gemeente.')).toBeTruthy();
  });

  it('zegt aan iedereen welke aanvragen jeugdhulp er niet in staan, ook bij een lege lijst (V-J26, AUD-035)', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: [] });
    opRaadplegingen();

    await screen.findByText('Er staat nog niets in de lijst.');
    expect(
      screen.getByText(
        'Een aanvraag voor jeugdhulp staat hier alleen als u die zelf deed en nu voor het kind mag handelen.',
      ),
    ).toBeTruthy();
    // Dezelfde zin voor iedereen: hij zegt dus niet of er een aanvraag is, of waarom die ontbreekt (JG-I1).
    const grens = screen.getByText(/deed een andere ouder de aanvraag/i);
    expect(grens.textContent).toMatch(/is het kind twaalf jaar of ouder/);
    // Ook hulp die met een verwijzing begon staat er niet in, en dat leest iedereen: zo zegt het scherm niets over deze ene persoon (JG-I1).
    expect(grens.textContent).toMatch(/vroeg een aanbieder om de hulp na een verwijzing van een arts/);
    // Het narekenen staat niet per inwoner in de audit (R-067 van inkomen); ook dat leest iedereen.
    expect(screen.getByText(/controleert soms alle berekeningen van bijzondere bijstand tegelijk/)).toBeTruthy();
    expect(screen.queryByText(/nog niet volledig/)).toBeNull();
  });

  it('een lege lijst', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: [] });
    opRaadplegingen();

    expect(await screen.findByText('Er staat nog niets in de lijst.')).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Wie uw gegevens zag' })).toBeNull();
  });

  it('kon niet worden opgehaald: een melding, en geen lijst', async () => {
    bff.routes[LIJST] = () => ({ status: 500 });
    opRaadplegingen();

    expect((await screen.findByRole('alert')).textContent).toContain('De lijst kon niet worden opgehaald.');
    expect(screen.queryByRole('list', { name: 'Wie uw gegevens zag' })).toBeNull();
  });

  it('een rol die het portaal niet kent, is een fout en geen lege regel', async () => {
    bff.routes[LIJST] = () => ({ status: 200, lichaam: [{ ...raadplegingen[0], rol: 'onbekend' }] });
    opRaadplegingen();

    expect(await screen.findByRole('alert')).toBeTruthy();
  });

  it('mijn zaken heeft een link naar het scherm', async () => {
    window.history.replaceState({}, '', '/');
    bff.routes['GET /api/portaal/meldingen'] = () => ({ status: 200, lichaam: [] });
    render(<App />);

    const link = await screen.findByRole('link', { name: 'Wie zag mijn gegevens' });
    expect(link.getAttribute('href')).toBe('/raadplegingen');
  });
});
